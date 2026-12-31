import {
  BadRequestException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
  forwardRef,
} from '@nestjs/common';
import type {
  ScheduledJobDTO,
  ScheduledJobRunDetailResponse,
  ScheduledJobRunDTO,
  ScheduledJobRunsResponse,
  ScheduledJobRunStatus,
  ScheduledJobStatus,
  ScheduleRecurrence,
  UpdateScheduledJobInput,
} from '@repo/types';
import { compileRecurrenceToCron } from '@repo/utils/schedules';
import type { ScheduledJob, ScheduledJobRun } from '../../generated/prisma/client.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { PushNotificationService } from '../notifications/push-notification.service.js';
import { AgentService } from '../agent/agent.service.js';
import { QStashService } from './qstash.service.js';

export const MAX_ACTIVE_SCHEDULED_JOBS = 10;
export const MAX_CONSECUTIVE_JOB_FAILURES = 3;
export const MAX_RUNS_PER_SCHEDULE = 50;

export interface CreateScheduledJobInput {
  userId: string;
  conversationId?: string | null;
  title: string;
  prompt: string;
  recurrence: ScheduleRecurrence;
  timeOfDay: string;
  daysOfWeek?: number[];
  dayOfMonth?: number | null;
  runAt?: string | null;
  timezone?: string;
}

function toDto(
  row: ScheduledJob,
  counts?: { runsCount?: number; unreadRunsCount?: number },
): ScheduledJobDTO {
  return {
    id: row.id,
    conversationId: row.conversationId ?? null,
    title: row.title,
    prompt: row.prompt,
    recurrence: row.recurrence as ScheduleRecurrence,
    timeOfDay: row.timeOfDay,
    daysOfWeek: row.daysOfWeek ?? [],
    dayOfMonth: row.dayOfMonth ?? null,
    runAt: row.runAt ? row.runAt.toISOString() : null,
    timezone: row.timezone,
    status: row.status as ScheduledJobStatus,
    lastRunAt: row.lastRunAt ? row.lastRunAt.toISOString() : null,
    nextRunAt: row.nextRunAt ? row.nextRunAt.toISOString() : null,
    consecutiveFailures: row.consecutiveFailures,
    lastError: row.lastError ?? null,
    ...(counts?.runsCount !== undefined ? { runsCount: counts.runsCount } : {}),
    ...(counts?.unreadRunsCount !== undefined
      ? { unreadRunsCount: counts.unreadRunsCount }
      : {}),
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function toRunDto(row: ScheduledJobRun): ScheduledJobRunDTO {
  return {
    id: row.id,
    jobId: row.jobId,
    title: row.title,
    content: row.content,
    status: row.status as ScheduledJobRunStatus,
    error: row.error ?? null,
    isRead: row.isRead,
    readAt: row.readAt ? row.readAt.toISOString() : null,
    createdAt: row.createdAt.toISOString(),
  };
}

function resolveScheduleSpec(input: {
  recurrence: ScheduleRecurrence;
  timeOfDay: string;
  daysOfWeek?: number[];
  dayOfMonth?: number | null;
  runAt?: string | null;
  timezone?: string;
}) {
  const timezone = (input.timezone || 'UTC').trim() || 'UTC';
  const daysOfWeek =
    input.recurrence === 'weekly'
      ? (input.daysOfWeek?.length ? input.daysOfWeek : [1])
      : [];
  const dayOfMonth =
    input.recurrence === 'monthly' ? (input.dayOfMonth ?? 1) : null;

  let runAt: Date | null = null;
  if (input.recurrence === 'once') {
    if (!input.runAt) {
      throw new BadRequestException(
        'One-off schedules require a valid runAt ISO timestamp.',
      );
    }
    const parsed = new Date(input.runAt);
    if (Number.isNaN(parsed.getTime())) {
      throw new BadRequestException('Invalid runAt timestamp.');
    }
    runAt = parsed;
  }

  let cronExpression: string | null;
  try {
    cronExpression = compileRecurrenceToCron({
      recurrence: input.recurrence,
      timeOfDay: input.timeOfDay,
      daysOfWeek,
      dayOfMonth,
      timezone,
    });
  } catch (err) {
    throw new BadRequestException(
      err instanceof Error ? err.message : 'Invalid schedule configuration',
    );
  }

  return { timezone, daysOfWeek, dayOfMonth, runAt, cronExpression };
}

@Injectable()
export class JobsService {
  private readonly logger = new Logger(JobsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly qstash: QStashService,
    private readonly push: PushNotificationService,
    @Inject(forwardRef(() => AgentService))
    private readonly agentService: AgentService,
  ) {}

  async listForUser(userId: string): Promise<ScheduledJobDTO[]> {
    const [rows, totalGroups, unreadGroups] = await Promise.all([
      this.prisma.scheduledJob.findMany({
        where: { userId },
        orderBy: [{ status: 'asc' }, { updatedAt: 'desc' }],
      }),
      this.prisma.scheduledJobRun.groupBy({
        by: ['jobId'],
        where: { userId },
        _count: { _all: true },
      }),
      this.prisma.scheduledJobRun.groupBy({
        by: ['jobId'],
        where: { userId, isRead: false },
        _count: { _all: true },
      }),
    ]);

    const totalByJob = new Map(totalGroups.map((g) => [g.jobId, g._count._all]));
    const unreadByJob = new Map(unreadGroups.map((g) => [g.jobId, g._count._all]));

    return rows.map((row) =>
      toDto(row, {
        runsCount: totalByJob.get(row.id) ?? 0,
        unreadRunsCount: unreadByJob.get(row.id) ?? 0,
      }),
    );
  }

  async findByConversation(
    userId: string,
    conversationId: string,
  ): Promise<ScheduledJobDTO | null> {
    const row = await this.prisma.scheduledJob.findFirst({
      where: { userId, conversationId },
      orderBy: { createdAt: 'desc' },
    });
    return row ? toDto(row) : null;
  }

  async listRunsForUser(
    userId: string,
    options?: {
      jobId?: string;
      status?: 'unread' | 'failed';
      q?: string;
      limit?: number;
      offset?: number;
    },
  ): Promise<ScheduledJobRunsResponse> {
    const limit = Math.min(Math.max(options?.limit ?? 20, 1), 100);
    const offset = Math.max(options?.offset ?? 0, 0);
    const query = options?.q?.trim();

    const [rows, unreadCount] = await Promise.all([
      this.prisma.scheduledJobRun.findMany({
        where: {
          userId,
          ...(options?.jobId ? { jobId: options.jobId } : {}),
          ...(options?.status === 'unread' ? { isRead: false } : {}),
          ...(options?.status === 'failed' ? { status: 'failed' } : {}),
          ...(query
            ? {
                OR: [
                  { title: { contains: query, mode: 'insensitive' } },
                  { content: { contains: query, mode: 'insensitive' } },
                ],
              }
            : {}),
        },
        orderBy: { createdAt: 'desc' },
        skip: offset,
        take: limit + 1,
      }),
      this.prisma.scheduledJobRun.count({
        where: { userId, isRead: false },
      }),
    ]);

    const hasMore = rows.length > limit;
    const pageRows = hasMore ? rows.slice(0, limit) : rows;

    return {
      runs: pageRows.map(toRunDto),
      unreadCount,
      hasMore,
      nextOffset: hasMore ? offset + pageRows.length : null,
    };
  }

  async getRunById(
    userId: string,
    runId: string,
  ): Promise<ScheduledJobRunDetailResponse> {
    const row = await this.prisma.scheduledJobRun.findUnique({
      where: { id: runId },
      include: { job: true },
    });
    if (!row || row.userId !== userId) {
      throw new NotFoundException('Scheduled run not found');
    }
    return {
      run: toRunDto(row),
      job: row.job ? toDto(row.job) : null,
    };
  }

  async markRunRead(
    userId: string,
    runId: string,
  ): Promise<{ ok: true; unreadCount: number }> {
    await this.prisma.scheduledJobRun.updateMany({
      where: { id: runId, userId, isRead: false },
      data: { isRead: true, readAt: new Date() },
    });
    const unreadCount = await this.prisma.scheduledJobRun.count({
      where: { userId, isRead: false },
    });
    return { ok: true, unreadCount };
  }

  async markAllRunsRead(
    userId: string,
  ): Promise<{ ok: true; unreadCount: number }> {
    await this.prisma.scheduledJobRun.updateMany({
      where: { userId, isRead: false },
      data: { isRead: true, readAt: new Date() },
    });
    return { ok: true, unreadCount: 0 };
  }

  async create(input: CreateScheduledJobInput): Promise<ScheduledJobDTO> {
    await this.assertActiveLimit(input.userId);
    const spec = resolveScheduleSpec(input);

    const created = await this.prisma.scheduledJob.create({
      data: {
        userId: input.userId,
        conversationId: input.conversationId ?? null,
        title: input.title.trim().slice(0, 120),
        prompt: input.prompt.trim(),
        recurrence: input.recurrence,
        timeOfDay: input.timeOfDay,
        ...spec,
        status: 'active',
        nextRunAt: spec.runAt,
      },
    });

    const externalScheduleId = await this.qstash.upsertSchedule({
      jobId: created.id,
      cronExpression: spec.cronExpression,
      runAt: spec.runAt,
    });

    const finalRow = externalScheduleId
      ? await this.prisma.scheduledJob.update({
          where: { id: created.id },
          data: { externalScheduleId },
        })
      : created;

    return toDto(finalRow);
  }

  async update(
    userId: string,
    jobId: string,
    patch: UpdateScheduledJobInput,
  ): Promise<ScheduledJobDTO> {
    const existing = await this.requireOwnedJob(userId, jobId);
    const recurrence = (patch.recurrence ?? existing.recurrence) as ScheduleRecurrence;
    const timeOfDay = patch.timeOfDay ?? existing.timeOfDay;
    const spec = resolveScheduleSpec({
      recurrence,
      timeOfDay,
      daysOfWeek: patch.daysOfWeek ?? existing.daysOfWeek,
      dayOfMonth: patch.dayOfMonth ?? existing.dayOfMonth,
      runAt: patch.runAt !== undefined ? patch.runAt : existing.runAt?.toISOString() ?? null,
      timezone: patch.timezone ?? existing.timezone,
    });

    const timingChanged =
      recurrence !== existing.recurrence ||
      timeOfDay !== existing.timeOfDay ||
      spec.timezone !== existing.timezone ||
      spec.cronExpression !== existing.cronExpression ||
      spec.runAt?.getTime() !== existing.runAt?.getTime();

    let externalScheduleId = existing.externalScheduleId;
    if (timingChanged && existing.status === 'active') {
      await this.qstash.deleteSchedule(existing.externalScheduleId, existing.recurrence);
      externalScheduleId = await this.qstash.upsertSchedule({
        jobId: existing.id,
        cronExpression: spec.cronExpression,
        runAt: spec.runAt,
      });
    }

    const updated = await this.prisma.scheduledJob.update({
      where: { id: existing.id },
      data: {
        ...(patch.title !== undefined ? { title: patch.title.trim().slice(0, 120) } : {}),
        ...(patch.prompt !== undefined ? { prompt: patch.prompt.trim() } : {}),
        recurrence,
        timeOfDay,
        ...spec,
        externalScheduleId,
        ...(recurrence === 'once' ? { nextRunAt: spec.runAt } : {}),
      },
    });

    return toDto(updated);
  }

  async pause(userId: string, jobId: string): Promise<ScheduledJobDTO> {
    const existing = await this.requireOwnedJob(userId, jobId);
    await this.qstash.deleteSchedule(existing.externalScheduleId, existing.recurrence);

    const updated = await this.prisma.scheduledJob.update({
      where: { id: existing.id },
      data: { status: 'paused', externalScheduleId: null },
    });
    return toDto(updated);
  }

  async resume(userId: string, jobId: string): Promise<ScheduledJobDTO> {
    const existing = await this.requireOwnedJob(userId, jobId);
    if (existing.status === 'active') return toDto(existing);

    await this.assertActiveLimit(userId);
    const externalScheduleId = await this.qstash.upsertSchedule({
      jobId: existing.id,
      cronExpression: existing.cronExpression,
      runAt: existing.runAt,
    });

    const updated = await this.prisma.scheduledJob.update({
      where: { id: existing.id },
      data: {
        status: 'active',
        externalScheduleId,
        consecutiveFailures: 0,
        lastError: null,
      },
    });
    return toDto(updated);
  }

  async delete(userId: string, jobId: string): Promise<{ ok: true; id: string }> {
    const existing = await this.requireOwnedJob(userId, jobId);
    await this.qstash.deleteSchedule(existing.externalScheduleId, existing.recurrence);
    await this.prisma.scheduledJob.delete({ where: { id: existing.id } });
    return { ok: true, id: existing.id };
  }

  async runNow(
    userId: string,
    jobId: string,
  ): Promise<{ ok: true; runId?: string; preview: string }> {
    await this.requireOwnedJob(userId, jobId);
    return this.executeJob(jobId, { allowPaused: true });
  }

  async executeJob(
    jobId: string,
    options?: { allowPaused?: boolean },
  ): Promise<{ ok: true; runId?: string; preview: string }> {
    const job = await this.prisma.scheduledJob.findUnique({ where: { id: jobId } });
    if (!job) {
      throw new NotFoundException(`Scheduled job ${jobId} not found`);
    }

    if (job.status !== 'active' && !options?.allowPaused) {
      this.logger.log(`Skipping job=${jobId} because status=${job.status}`);
      return { ok: true, preview: 'Skipped (inactive)' };
    }

    try {
      const { text } = await this.agentService.runHeadlessTurn({
        userId: job.userId,
        prompt: job.prompt,
        timezone: job.timezone,
      });

      const preview =
        text.replace(/\s+/g, ' ').trim().slice(0, 160) ||
        'Your scheduled update is ready.';

      const run = await this.prisma.scheduledJobRun.create({
        data: {
          jobId: job.id,
          userId: job.userId,
          title: job.title,
          content: text,
          status: 'completed',
          isRead: false,
        },
      });

      await this.prisma.scheduledJob.update({
        where: { id: job.id },
        data: {
          lastRunAt: new Date(),
          consecutiveFailures: 0,
          lastError: null,
          ...(job.recurrence === 'once'
            ? { status: 'completed', externalScheduleId: null }
            : {}),
        },
      });

      await this.push.sendPushNotification({
        userId: job.userId,
        title: job.title,
        body: preview,
        data: {
          type: 'scheduled_job',
          jobId: job.id,
          runId: run.id,
        },
      });

      return { ok: true, runId: run.id, preview };
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      const nextFailures = job.consecutiveFailures + 1;
      const shouldPause = nextFailures >= MAX_CONSECUTIVE_JOB_FAILURES;

      this.logger.error(
        `Scheduled job ${job.id} failed (${nextFailures}/${MAX_CONSECUTIVE_JOB_FAILURES}): ${message}`,
      );

      if (shouldPause) {
        await this.qstash.deleteSchedule(job.externalScheduleId, job.recurrence);
      }

      const failedRun = await this.prisma.scheduledJobRun.create({
        data: {
          jobId: job.id,
          userId: job.userId,
          title: job.title,
          content: '',
          status: 'failed',
          error: message.slice(0, 1000),
          isRead: false,
        },
      });

      await this.prisma.scheduledJob.update({
        where: { id: job.id },
        data: {
          consecutiveFailures: nextFailures,
          lastError: message.slice(0, 1000),
          ...(shouldPause ? { status: 'paused', externalScheduleId: null } : {}),
        },
      });

      if (shouldPause) {
        await this.push.sendPushNotification({
          userId: job.userId,
          title: `${job.title} paused`,
          body: 'Paused after 3 failed runs. Tap to inspect and resume.',
          data: {
            type: 'scheduled_job',
            jobId: job.id,
            runId: failedRun.id,
          },
        });
      }

      throw error;
    }
  }

  /**
   * Weekly maintenance task: keeps the latest MAX_RUNS_PER_SCHEDULE runs per job
   * in a single bulk SQL delete. Invoked via QStash POST /api/v1/jobs/scheduled/prune.
   */
  async pruneAllOldRuns(): Promise<{ ok: true; deleted: number }> {
    const deleted = await this.prisma.client.$executeRaw`
      DELETE FROM "scheduled_job_runs"
      WHERE "id" IN (
        SELECT "id" FROM (
          SELECT "id",
                 ROW_NUMBER() OVER (PARTITION BY "jobId" ORDER BY "createdAt" DESC) AS rn
          FROM "scheduled_job_runs"
        ) ranked
        WHERE ranked.rn > ${MAX_RUNS_PER_SCHEDULE}
      )
    `;
    this.logger.log(`Pruned ${deleted} old scheduled job run(s)`);
    return { ok: true, deleted: Number(deleted) };
  }

  private async assertActiveLimit(userId: string): Promise<void> {
    const activeCount = await this.prisma.scheduledJob.count({
      where: { userId, status: 'active' },
    });
    if (activeCount >= MAX_ACTIVE_SCHEDULED_JOBS) {
      throw new BadRequestException(
        `You can have at most ${MAX_ACTIVE_SCHEDULED_JOBS} active scheduled tasks. Pause or delete one first.`,
      );
    }
  }

  private async requireOwnedJob(userId: string, jobId: string): Promise<ScheduledJob> {
    const job = await this.prisma.scheduledJob.findUnique({ where: { id: jobId } });
    if (!job || job.userId !== userId) {
      throw new NotFoundException('Scheduled task not found');
    }
    return job;
  }
}
