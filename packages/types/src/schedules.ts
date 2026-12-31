export type ScheduleRecurrence = 'once' | 'daily' | 'weekly' | 'monthly';

export type ScheduledJobStatus = 'active' | 'paused' | 'completed';

export interface ScheduledJobDTO {
  id: string;
  conversationId: string | null;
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
  runsCount?: number;
  unreadRunsCount?: number;
  createdAt: string;
  updatedAt: string;
}

export type ScheduledJobRunStatus = 'completed' | 'failed';

export interface ScheduledJobRunDTO {
  id: string;
  jobId: string;
  title: string;
  content: string;
  status: ScheduledJobRunStatus;
  error: string | null;
  isRead: boolean;
  readAt: string | null;
  createdAt: string;
}

export interface ScheduledJobRunsResponse {
  runs: ScheduledJobRunDTO[];
  unreadCount: number;
  hasMore: boolean;
  nextOffset: number | null;
}

export interface ScheduledJobRunDetailResponse {
  run: ScheduledJobRunDTO;
  job: ScheduledJobDTO | null;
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
