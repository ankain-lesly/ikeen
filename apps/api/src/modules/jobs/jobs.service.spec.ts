import { BadRequestException } from '@nestjs/common';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  JobsService,
  MAX_ACTIVE_SCHEDULED_JOBS,
  MAX_CONSECUTIVE_JOB_FAILURES,
} from './jobs.service.js';

function makeJobRow(overrides: Record<string, unknown> = {}) {
  const now = new Date('2026-12-30T10:00:00.000Z');
  return {
    id: 'job-1',
    userId: 'user-1',
    title: 'Morning workout',
    prompt: 'Send my 20 min bodyweight workout',
    recurrence: 'daily',
    cronExpression: 'CRON_TZ=UTC 0 6 * * *',
    timeOfDay: '06:00',
    daysOfWeek: [],
    dayOfMonth: null,
    runAt: null,
    timezone: 'UTC',
    status: 'active',
    externalScheduleId: 'qstash-sched-1',
    consecutiveFailures: 0,
    lastRunAt: null,
    nextRunAt: null,
    lastError: null,
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
}

function makeRunRow(overrides: Record<string, unknown> = {}) {
  const now = new Date('2026-12-31T10:00:00.000Z');
  return {
    id: 'run-1',
    jobId: 'job-1',
    userId: 'user-1',
    title: 'Morning workout',
    content: 'Today: Push-ups 3x10, Squats 3x12.',
    status: 'completed',
    error: null,
    isRead: false,
    readAt: null,
    createdAt: now,
    ...overrides,
  };
}

describe('JobsService', () => {
  const prisma = {
    scheduledJob: {
      count: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
      findMany: vi.fn(),
      findFirst: vi.fn(),
      findUnique: vi.fn(),
      delete: vi.fn(),
    },
    scheduledJobRun: {
      count: vi.fn(),
      create: vi.fn(),
      deleteMany: vi.fn(),
      findMany: vi.fn(),
      findUnique: vi.fn(),
      groupBy: vi.fn(),
      updateMany: vi.fn(),
    },
  };

  const qstash = {
    upsertSchedule: vi.fn(),
    deleteSchedule: vi.fn(),
  };

  const push = {
    sendPushNotification: vi.fn(),
  };

  const agentService = {
    runHeadlessTurn: vi.fn(),
  };

  let service: JobsService;

  beforeEach(() => {
    vi.clearAllMocks();
    service = new JobsService(
      prisma as never,
      qstash as never,
      push as never,
      agentService as never,
    );
  });

  it('creates a standalone daily schedule and registers QStash', async () => {
    prisma.scheduledJob.count.mockResolvedValue(0);
    prisma.scheduledJob.create.mockResolvedValue(makeJobRow({ externalScheduleId: null }));
    qstash.upsertSchedule.mockResolvedValue('qstash-sched-1');
    prisma.scheduledJob.update.mockResolvedValue(makeJobRow());

    const job = await service.create({
      userId: 'user-1',
      title: 'Morning workout',
      prompt: 'Send my 20 min bodyweight workout',
      recurrence: 'daily',
      timeOfDay: '06:00',
      timezone: 'UTC',
    });

    expect(job.id).toBe('job-1');
    expect(qstash.upsertSchedule).toHaveBeenCalledWith({
      jobId: 'job-1',
      cronExpression: 'CRON_TZ=UTC 0 6 * * *',
      runAt: null,
    });
  });

  it('rejects creating more than MAX_ACTIVE_SCHEDULED_JOBS active schedules', async () => {
    prisma.scheduledJob.count.mockResolvedValue(MAX_ACTIVE_SCHEDULED_JOBS);

    await expect(
      service.create({
        userId: 'user-1',
        title: 'Overflow',
        prompt: 'Test',
        recurrence: 'daily',
        timeOfDay: '08:00',
      }),
    ).rejects.toThrow(BadRequestException);
  });

  it('executes a one-off job headlessly, persists ScheduledJobRun, and sends Expo Push with runId', async () => {
    prisma.scheduledJob.findUnique.mockResolvedValue(
      makeJobRow({ recurrence: 'once', cronExpression: null }),
    );
    agentService.runHeadlessTurn.mockResolvedValue({
      text: 'Today: Push-ups 3x10, Squats 3x12.',
    });
    prisma.scheduledJobRun.create.mockResolvedValue(makeRunRow());
    prisma.scheduledJob.update.mockResolvedValue(makeJobRow({ status: 'completed' }));
    push.sendPushNotification.mockResolvedValue({ ok: true });

    const res = await service.executeJob('job-1');

    expect(res.ok).toBe(true);
    expect(res.runId).toBe('run-1');
    expect(prisma.scheduledJobRun.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          jobId: 'job-1',
          userId: 'user-1',
          status: 'completed',
          isRead: false,
        }),
      }),
    );
    expect(push.sendPushNotification).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: 'user-1',
        title: 'Morning workout',
        data: { type: 'scheduled_job', jobId: 'job-1', runId: 'run-1' },
      }),
    );
  });

  it('records failed run, auto-pauses, and notifies with runId after MAX_CONSECUTIVE_JOB_FAILURES', async () => {
    prisma.scheduledJob.findUnique.mockResolvedValue(
      makeJobRow({ consecutiveFailures: MAX_CONSECUTIVE_JOB_FAILURES - 1 }),
    );
    agentService.runHeadlessTurn.mockRejectedValue(new Error('Provider timeout'));
    qstash.deleteSchedule.mockResolvedValue(undefined);
    prisma.scheduledJobRun.create.mockResolvedValue(
      makeRunRow({ id: 'run-fail-1', status: 'failed', error: 'Provider timeout' }),
    );
    prisma.scheduledJob.update.mockResolvedValue(makeJobRow({ status: 'paused' }));
    push.sendPushNotification.mockResolvedValue({ ok: true });

    await expect(service.executeJob('job-1')).rejects.toThrow('Provider timeout');

    expect(qstash.deleteSchedule).toHaveBeenCalledWith('qstash-sched-1', 'daily');
    expect(prisma.scheduledJobRun.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          jobId: 'job-1',
          status: 'failed',
          error: 'Provider timeout',
        }),
      }),
    );
    expect(push.sendPushNotification).toHaveBeenCalledWith(
      expect.objectContaining({
        title: 'Morning workout paused',
        data: { type: 'scheduled_job', jobId: 'job-1', runId: 'run-fail-1' },
      }),
    );
  });

  it('lists runs with unreadCount and marks a run read', async () => {
    prisma.scheduledJobRun.findMany.mockResolvedValue([makeRunRow()]);
    prisma.scheduledJobRun.count.mockResolvedValueOnce(1).mockResolvedValueOnce(0);
    prisma.scheduledJobRun.updateMany.mockResolvedValue({ count: 1 });

    const list = await service.listRunsForUser('user-1', { status: 'unread' });
    expect(list.runs).toHaveLength(1);
    expect(list.unreadCount).toBe(1);

    const readRes = await service.markRunRead('user-1', 'run-1');
    expect(readRes).toEqual({ ok: true, unreadCount: 0 });
  });
});
