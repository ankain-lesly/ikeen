import { tool } from 'ai';
import { z } from 'zod';
import { formatScheduleSubtitle } from '@repo/utils/schedules';
import type { JobsService } from '../../jobs/jobs.service.js';
import {
  ikeenAgentCallOptionsSchema as contextSchema,
  optionalId,
  optionalNullable,
  toolFailure,
} from '../call-options.js';

const recurrenceSchema = z.enum(['once', 'daily', 'weekly', 'monthly']);
const timeOfDaySchema = z
  .string()
  .regex(/^([01]\d|2[0-3]):([0-5]\d)$/, 'Expected 24-hour HH:mm format (e.g. "06:00", "14:30")');

export function createScheduleTools({ jobsService }: { jobsService: JobsService }) {
  async function resolveTargetJobId(
    userId: string,
    conversationId: string,
    explicitJobId?: string,
  ): Promise<{ jobId?: string; error?: string }> {
    if (explicitJobId) return { jobId: explicitJobId };
    if (conversationId && conversationId !== 'headless') {
      const linked = await jobsService.findByConversation(userId, conversationId);
      if (linked) return { jobId: linked.id };
    }
    const jobs = await jobsService.listForUser(userId);
    if (jobs.length === 1 && jobs[0]) {
      return { jobId: jobs[0].id };
    }
    if (jobs.length === 0) {
      return { error: 'You do not have any scheduled tasks yet.' };
    }
    return {
      error:
        'Multiple scheduled tasks exist. Call listScheduledJobs to identify the exact jobId before updating or toggling.',
    };
  }

  return {
    createScheduledJob: tool({
      description:
        'Create a standalone recurring or one-off scheduled task. NEVER guess or invent timeOfDay (HH:mm), recurrence, or vague scope—always call askUserQuestions first when any of these are missing. Synthesize a rich, detailed, self-contained `prompt` that produces high-signal responses on every run.',
      contextSchema,
      inputSchema: z.object({
        title: z.string().min(1).max(120).describe('Short schedule title (e.g. "Morning workout")'),
        prompt: z
          .string()
          .min(1)
          .max(4000)
          .describe(
            'Rich, constructive, self-contained prompt the agent will run at each scheduled time. Include exact deliverables, structure/format, length/count, rotation rules, tone, constraints, and which workspace tools (reminders, notes, webSearch) to consult so every headless run is high quality.',
          ),
        recurrence: recurrenceSchema,
        timeOfDay: timeOfDaySchema.describe('24-hour HH:mm time in the user timezone'),
        daysOfWeek: optionalNullable(z.array(z.number().int().min(0).max(6))).describe(
          'For weekly schedules: array of days 0=Sun..6=Sat',
        ),
        dayOfMonth: optionalNullable(z.number().int().min(1).max(28)).describe(
          'For monthly schedules: day of month 1..28',
        ),
        runAt: optionalNullable(z.string()).describe(
          'For once schedules: ISO-8601 UTC timestamp for execution',
        ),
        timezone: optionalNullable(z.string()).describe(
          'Optional IANA timezone override; omit to use the user device timezone',
        ),
      }),
      execute: async (input, { context }) => {
        try {
          const job = await jobsService.create({
            userId: context.userId,
            conversationId: context.conversationId,
            title: input.title,
            prompt: input.prompt,
            recurrence: input.recurrence,
            timeOfDay: input.timeOfDay,
            daysOfWeek: input.daysOfWeek,
            dayOfMonth: input.dayOfMonth ?? null,
            runAt: input.runAt ?? null,
            timezone: input.timezone ?? context.userTimezone ?? 'UTC',
          });
          return { ok: true as const, job, subtitle: formatScheduleSubtitle(job) };
        } catch (err) {
          return toolFailure(
            err instanceof Error ? err.message : 'Failed to create scheduled task',
          );
        }
      },
    }),

    updateScheduledJob: tool({
      description:
        'Update an existing scheduled task (title, prompt, recurrence, or time) by jobId. If jobId is unknown, call listScheduledJobs first.',
      contextSchema,
      inputSchema: z.object({
        jobId: optionalId,
        title: optionalNullable(z.string().min(1).max(120)),
        prompt: optionalNullable(z.string().min(1).max(4000)),
        recurrence: optionalNullable(recurrenceSchema),
        timeOfDay: optionalNullable(timeOfDaySchema),
        daysOfWeek: optionalNullable(z.array(z.number().int().min(0).max(6))),
        dayOfMonth: optionalNullable(z.number().int().min(1).max(28)),
        runAt: optionalNullable(z.string()),
        timezone: optionalNullable(z.string()),
      }),
      execute: async ({ jobId, ...patch }, { context }) => {
        try {
          const resolved = await resolveTargetJobId(
            context.userId,
            context.conversationId,
            jobId,
          );
          if (!resolved.jobId) {
            return toolFailure(resolved.error ?? 'Scheduled task not found.');
          }
          const job = await jobsService.update(context.userId, resolved.jobId, patch);
          return { ok: true as const, job, subtitle: formatScheduleSubtitle(job) };
        } catch (err) {
          return toolFailure(
            err instanceof Error ? err.message : 'Failed to update scheduled task',
          );
        }
      },
    }),

    listScheduledJobs: tool({
      description: 'List all active, paused, and completed scheduled tasks for the user.',
      contextSchema,
      inputSchema: z.object({}),
      execute: async (_input, { context }) => {
        const jobs = await jobsService.listForUser(context.userId);
        return {
          ok: true as const,
          count: jobs.length,
          jobs: jobs.map((job) => ({
            id: job.id,
            title: job.title,
            status: job.status,
            subtitle: formatScheduleSubtitle(job),
          })),
        };
      },
    }),

    getScheduledRun: tool({
      description:
        'Fetch the full output and metadata of a specific scheduled task run by runId (use when the user follows up on a scheduled run reference).',
      contextSchema,
      inputSchema: z.object({
        runId: z.string().min(1).describe('The scheduled run ID to inspect'),
      }),
      execute: async ({ runId }, { context }) => {
        try {
          const detail = await jobsService.getRunById(context.userId, runId);
          return {
            ok: true as const,
            run: detail.run,
            job: detail.job
              ? {
                  id: detail.job.id,
                  title: detail.job.title,
                  status: detail.job.status,
                  subtitle: formatScheduleSubtitle(detail.job),
                }
              : null,
          };
        } catch (err) {
          return toolFailure(
            err instanceof Error ? err.message : 'Scheduled run not found',
          );
        }
      },
    }),

    toggleScheduledJob: tool({
      description:
        'Pause, resume, or delete a scheduled task by jobId. If jobId is unknown, call listScheduledJobs first.',
      contextSchema,
      inputSchema: z.object({
        jobId: optionalId,
        action: z.enum(['pause', 'resume', 'delete']),
      }),
      execute: async ({ jobId, action }, { context }) => {
        try {
          const resolved = await resolveTargetJobId(
            context.userId,
            context.conversationId,
            jobId,
          );
          if (!resolved.jobId) {
            return toolFailure(resolved.error ?? 'Scheduled task not found.');
          }
          if (action === 'delete') {
            await jobsService.delete(context.userId, resolved.jobId);
            return { ok: true as const, action: 'delete', jobId: resolved.jobId };
          }
          const job =
            action === 'pause'
              ? await jobsService.pause(context.userId, resolved.jobId)
              : await jobsService.resume(context.userId, resolved.jobId);
          return {
            ok: true as const,
            action,
            job,
            subtitle: formatScheduleSubtitle(job),
          };
        } catch (err) {
          return toolFailure(
            err instanceof Error ? err.message : 'Failed to update scheduled task status',
          );
        }
      },
    }),
  };
}
