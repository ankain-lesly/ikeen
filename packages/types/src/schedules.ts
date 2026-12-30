export type ScheduleRecurrence = 'once' | 'daily' | 'weekly' | 'monthly';

export type ScheduledJobStatus = 'active' | 'paused' | 'completed';

export interface ScheduledJobDTO {
  id: string;
  conversationId: string;
  title: string;
  prompt: string;
  recurrence: ScheduleRecurrence;
  timeOfDay: string; // 'HH:mm' in user's IANA timezone
  daysOfWeek: number[]; // 0-6 (Sun-Sat) for weekly
  dayOfMonth: number | null; // 1-28 for monthly
  runAt: string | null; // ISO UTC timestamp for 'once'
  timezone: string;
  status: ScheduledJobStatus;
  lastRunAt: string | null;
  nextRunAt: string | null;
  consecutiveFailures: number;
  lastError: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface UpdateScheduledJobInput {
  title?: string;
  prompt?: string;
  recurrence?: ScheduleRecurrence;
  timeOfDay?: string;
  daysOfWeek?: number[];
  dayOfMonth?: number | null;
  runAt?: string | null;
  timezone?: string;
}

export interface ClarifyingQuestion {
  id: string;
  question: string;
  options: string[];
  multiSelect?: boolean;
  allowCustom?: boolean;
  skippable?: boolean;
}

export interface ClarifyingQuestionOutput {
  answers: Record<string, string | string[] | null>;
  skipped?: boolean;
}
