import {
  CanActivate,
  ExecutionContext,
  HttpException,
  HttpStatus,
  Injectable,
} from '@nestjs/common';

interface RateLimitEntry {
  count: number;
  resetAt: number;
}

const RATE_LIMIT_MAX_REQUESTS = 30;
const RATE_LIMIT_WINDOW_MS = 60_000;
const MAX_STORE_SIZE = 5_000;

@Injectable()
export class AgentRateLimitGuard implements CanActivate {
  private readonly rateStore = new Map<string, RateLimitEntry>();

  canActivate(context: ExecutionContext): boolean {
    const req = context
      .switchToHttp()
      .getRequest<{ user?: { id?: string } }>();
    const userId = req.user?.id;
    if (!userId) return true;

    const now = Date.now();
    if (this.rateStore.size > MAX_STORE_SIZE) {
      this.pruneExpired(now);
    }

    const existing = this.rateStore.get(userId);
    if (!existing || existing.resetAt <= now) {
      this.rateStore.set(userId, {
        count: 1,
        resetAt: now + RATE_LIMIT_WINDOW_MS,
      });
    } else if (existing.count >= RATE_LIMIT_MAX_REQUESTS) {
      throw new HttpException(
        'Rate limit exceeded. Please wait a moment before sending more messages.',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    } else {
      existing.count += 1;
    }

    return true;
  }

  private pruneExpired(now: number): void {
    for (const [key, entry] of this.rateStore.entries()) {
      if (entry.resetAt <= now) {
        this.rateStore.delete(key);
      }
    }
  }
}
