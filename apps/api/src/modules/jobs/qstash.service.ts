import { Injectable, Logger } from '@nestjs/common';
import { Client, Receiver } from '@upstash/qstash';
import { EnvService } from '../../config/env.service.js';

export interface QStashSchedulePayload {
  jobId: string;
  cronExpression: string | null;
  runAt: Date | null;
}

@Injectable()
export class QStashService {
  private readonly logger = new Logger(QStashService.name);
  private readonly client: Client | null;
  private readonly receiver: Receiver | null;

  constructor(private readonly env: EnvService) {
    if (this.env.QSTASH_TOKEN) {
      this.client = new Client({
        token: this.env.QSTASH_TOKEN,
        ...(this.env.QSTASH_URL ? { baseUrl: this.env.QSTASH_URL } : {}),
      });
    } else {
      this.client = null;
      this.logger.warn(
        'QSTASH_TOKEN is not configured — scheduled jobs will persist in DB without external QStash triggers.',
      );
    }

    if (
      this.env.QSTASH_CURRENT_SIGNING_KEY &&
      this.env.QSTASH_NEXT_SIGNING_KEY
    ) {
      this.receiver = new Receiver({
        currentSigningKey: this.env.QSTASH_CURRENT_SIGNING_KEY,
        nextSigningKey: this.env.QSTASH_NEXT_SIGNING_KEY,
      });
    } else {
      this.receiver = null;
    }
  }

  isConfigured(): boolean {
    return this.client !== null;
  }

  async upsertSchedule(payload: QStashSchedulePayload): Promise<string | null> {
    if (!this.client) {
      this.logger.debug(
        `Skipping QStash upsert for job=${payload.jobId} (QSTASH_TOKEN unset)`,
      );
      return null;
    }

    const destination = this.env.getScheduledJobExecuteUrl();

    if (payload.cronExpression) {
      const created = await this.client.schedules.create({
        destination,
        cron: payload.cronExpression,
        body: JSON.stringify({ jobId: payload.jobId }),
        headers: { 'Content-Type': 'application/json' },
        retries: 2,
      });
      return created.scheduleId;
    }

    if (payload.runAt) {
      const notBefore = Math.floor(payload.runAt.getTime() / 1000);
      const published = await this.client.publishJSON({
        url: destination,
        body: { jobId: payload.jobId },
        notBefore,
        retries: 2,
      });
      return published.messageId;
    }

    return null;
  }

  async deleteSchedule(
    externalScheduleId: string | null | undefined,
    recurrence: string,
  ): Promise<void> {
    if (!this.client || !externalScheduleId) return;

    try {
      if (recurrence === 'once') {
        await this.client.messages.delete(externalScheduleId);
      } else {
        await this.client.schedules.delete(externalScheduleId);
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      this.logger.warn(
        `Ignoring QStash delete error for id=${externalScheduleId}: ${message}`,
      );
    }
  }

  async verifySignature(params: {
    signature: string;
    body: string;
    url?: string;
  }): Promise<boolean> {
    if (!this.receiver) {
      if (!this.env.isProduction) {
        this.logger.warn(
          'QStash signing keys unset in non-production — skipping signature verification.',
        );
        return true;
      }
      return false;
    }

    try {
      return await this.receiver.verify({
        signature: params.signature,
        body: params.body,
        url: params.url ?? this.env.getScheduledJobExecuteUrl(),
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      this.logger.warn(`QStash signature verification failed: ${message}`);
      return false;
    }
  }
}
