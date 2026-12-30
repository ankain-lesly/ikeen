import { ExecutionContext, HttpException } from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import { AgentRateLimitGuard } from './agent-rate-limit.guard.js';

function mockContext(userId?: string): ExecutionContext {
  return {
    switchToHttp: () => ({
      getRequest: () => ({ user: userId ? { id: userId } : undefined }),
    }),
  } as unknown as ExecutionContext;
}

describe('AgentRateLimitGuard', () => {
  it('enforces 30 requests per minute per user while isolating other users', () => {
    const guard = new AgentRateLimitGuard();
    const ctx1 = mockContext('user-1');
    const ctx2 = mockContext('user-2');

    for (let i = 0; i < 30; i++) {
      expect(guard.canActivate(ctx1)).toBe(true);
    }

    expect(() => guard.canActivate(ctx1)).toThrow(HttpException);
    expect(guard.canActivate(ctx2)).toBe(true);
  });

  it('allows unauthenticated requests through to JwtAuthGuard', () => {
    const guard = new AgentRateLimitGuard();
    expect(guard.canActivate(mockContext(undefined))).toBe(true);
  });
});
