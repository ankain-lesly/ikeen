import { Injectable, Logger } from '@nestjs/common';
import { Composio } from '@composio/core';
import { VercelProvider } from '@composio/vercel';
import type { ToolSet } from 'ai';

export type ComposioSessionTools = {
  tools: ToolSet;
  sessionId: string | null;
};

const CACHE_TTL_MS = 5 * 60_000;
const MAX_CACHE_ENTRIES = 1_000;

interface CachedSession {
  value: ComposioSessionTools;
  expiresAt: number;
}

@Injectable()
export class ComposioService {
  private readonly logger = new Logger(ComposioService.name);
  private readonly client = new Composio({ provider: new VercelProvider() });
  private readonly cache = new Map<string, CachedSession>();

  constructor() {
    this.logger.log('Composio sessions enabled');
  }

  async getSessionTools(
    userId: string,
    existingSessionId?: string | null,
  ): Promise<ComposioSessionTools> {
    const cacheKey = `${userId}:${existingSessionId ?? 'default'}`;
    const now = Date.now();
    const cached = this.cache.get(cacheKey);
    if (cached && cached.expiresAt > now) {
      return cached.value;
    }

    try {
      const session = existingSessionId
        ? await this.resumeOrCreate(userId, existingSessionId)
        : await this.client.create(userId);
      const tools = await session.tools();

      const result: ComposioSessionTools = {
        tools,
        sessionId: session.sessionId,
      };

      if (session.sessionId) {
        this.setCached(cacheKey, result, now);
        const resolvedKey = `${userId}:${session.sessionId}`;
        if (resolvedKey !== cacheKey) {
          this.setCached(resolvedKey, result, now);
        }
      }

      return result;
    } catch (error) {
      const message = error instanceof Error ? error.message : 'unknown error';
      this.logger.warn(
        `Composio session unavailable for user=${userId}: ${message}`,
      );
      return { tools: {}, sessionId: existingSessionId ?? null };
    }
  }

  private setCached(
    key: string,
    value: ComposioSessionTools,
    now: number,
  ): void {
    if (this.cache.size >= MAX_CACHE_ENTRIES) {
      for (const [k, entry] of this.cache.entries()) {
        if (entry.expiresAt <= now) {
          this.cache.delete(k);
        }
      }
      if (this.cache.size >= MAX_CACHE_ENTRIES) {
        const oldestKey = this.cache.keys().next().value;
        if (oldestKey) this.cache.delete(oldestKey);
      }
    }
    this.cache.set(key, { value, expiresAt: now + CACHE_TTL_MS });
  }

  private async resumeOrCreate(userId: string, sessionId: string) {
    try {
      return await this.client.use(sessionId);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'unknown error';
      this.logger.warn(
        `Composio session resume failed for user=${userId}: ${message}`,
      );
      return this.client.create(userId);
    }
  }
}
