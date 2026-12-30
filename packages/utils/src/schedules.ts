import type { ScheduleRecurrence } from '@repo/types';

const DAY_LABELS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;
const TIME_RE = /^([01]\d|2[0-3]):([0-5]\d)$/;

export interface ScheduleCronInput {
  recurrence: ScheduleRecurrence;
  timeOfDay: string;
  daysOfWeek?: number[];
  dayOfMonth?: number | null;
  timezone?: string;
}

/**
 * Validates and parses a 24-hour 'HH:mm' string into { hour, minute }.
 */
export function parseTimeOfDay(timeOfDay: string): { hour: number; minute: number } {
  const match = TIME_RE.exec(timeOfDay.trim());
  if (!match) {
    throw new Error(`Invalid timeOfDay "${timeOfDay}". Expected 24-hour HH:mm format.`);
  }
  return {
    hour: Number(match[1]),
    minute: Number(match[2]),
  };
}

/**
 * Compiles a recurring schedule into a QStash-compatible CRON_TZ expression.
 * Returns null for `once` schedules (which use one-off `notBefore` timestamps).
 */
export function compileRecurrenceToCron(input: ScheduleCronInput): string | null {
  if (input.recurrence === 'once') {
    return null;
  }

  const { hour, minute } = parseTimeOfDay(input.timeOfDay);
  const tz = (input.timezone || 'UTC').trim() || 'UTC';

  if (input.recurrence === 'daily') {
    return `CRON_TZ=${tz} ${minute} ${hour} * * *`;
  }

  if (input.recurrence === 'weekly') {
    const rawDays = input.daysOfWeek?.length ? input.daysOfWeek : [1];
    const uniqueDays = Array.from(
      new Set(rawDays.filter((d) => Number.isInteger(d) && d >= 0 && d <= 6)),
    ).sort((a, b) => a - b);
    if (uniqueDays.length === 0) {
      throw new Error('Weekly schedules require at least one valid dayOfWeek (0-6).');
    }
    return `CRON_TZ=${tz} ${minute} ${hour} * * ${uniqueDays.join(',')}`;
  }

  if (input.recurrence === 'monthly') {
    const dom = input.dayOfMonth ?? 1;
    if (!Number.isInteger(dom) || dom < 1 || dom > 28) {
      throw new Error('Monthly schedules require dayOfMonth between 1 and 28.');
    }
    return `CRON_TZ=${tz} ${minute} ${hour} ${dom} * *`;
  }

  throw new Error(`Unsupported recurrence: ${String(input.recurrence)}`);
}

/**
 * Formats 'HH:mm' into 12-hour display (e.g. '06:00' -> '6:00 AM', '14:30' -> '2:30 PM').
 */
export function formatTimeOfDay(timeOfDay: string): string {
  const match = TIME_RE.exec(timeOfDay.trim());
  if (!match) return timeOfDay;
  const hour24 = Number(match[1]);
  const minute = Number(match[2]);
  const period = hour24 >= 12 ? 'PM' : 'AM';
  const hour12 = hour24 % 12 || 12;
  const minStr = minute.toString().padStart(2, '0');
  return `${hour12}:${minStr} ${period}`;
}

export interface ScheduleSubtitleInput {
  recurrence: ScheduleRecurrence;
  timeOfDay: string;
  daysOfWeek?: number[];
  dayOfMonth?: number | null;
  runAt?: string | null;
  status?: string;
}

/**
 * Produces a concise human-readable cadence label matching the mobile schedule cards.
 */
export function formatScheduleSubtitle(job: ScheduleSubtitleInput): string {
  const time = formatTimeOfDay(job.timeOfDay);
  let cadence: string;

  if (job.recurrence === 'daily') {
    cadence = `Daily at ${time}`;
  } else if (job.recurrence === 'weekly') {
    const days = (job.daysOfWeek?.length ? job.daysOfWeek : [1])
      .filter((d) => d >= 0 && d <= 6)
      .sort((a, b) => a - b)
      .map((d) => DAY_LABELS[d]);
    cadence = `Every ${days.join(', ')} at ${time}`;
  } else if (job.recurrence === 'monthly') {
    const dom = job.dayOfMonth ?? 1;
    cadence = `Monthly on day ${dom} at ${time}`;
  } else if (job.runAt) {
    const date = new Date(job.runAt);
    const label = Number.isNaN(date.getTime())
      ? job.runAt
      : date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
    cadence = `Once · ${label} at ${time}`;
  } else {
    cadence = `Once at ${time}`;
  }

  if (job.status === 'paused') {
    return `Paused · ${cadence}`;
  }
  if (job.status === 'completed') {
    return `Completed · ${cadence}`;
  }
  return cadence;
}
