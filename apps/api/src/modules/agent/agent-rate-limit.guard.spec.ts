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
  it('enforces max 2 concurrent streams per user and releases slots cleanly', () => {
    const guard = new AgentRateLimitGuard();
    const ctx = mockContext('user-1');

    expect(guard.canActivate(ctx)).toBe(true);
    expect(guard.canActivate(ctx)).toBe(true);
    expect(() => guard.canActivate(ctx)).toThrow(HttpException);

    guard.releaseStream('user-1');
    expect(guard.canActivate(ctx)).toBe(true);
  });

  it('enforces 20 requests per minute per user while isolating other users', () => {
    const guard = new AgentRateLimitGuard();
    const ctx1 = mockContext('user-1');
    const ctx2 = mockContext('user-2');

    for (let i = 0; i < 20; i++) {
      expect(guard.canActivate(ctx1)).toBe(true);
      guard.releaseStream('user-1');
    }

    expect(() => guard.canActivate(ctx1)).toThrow(HttpException);
    expect(guard.canActivate(ctx2)).toBe(true);
  });
});
