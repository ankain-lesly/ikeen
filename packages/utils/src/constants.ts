export const FOLDER_PRESET_COLORS = [
  '#2563eb', // Blue
  '#16a34a', // Green
  '#9333ea', // Purple
  '#ef4444', // Red
  '#f97316', // Orange
  '#0d9488', // Teal
  '#ec4899', // Pink
  '#64748b', // Slate
] as const;

export const DEFAULT_FOLDER_COLOR = '#3b82f6';

export const MEDIA_UPLOAD_CONSTANTS = {
  MAX_RETRIES: 5, // Max retries before a media upload is marked 'failed'
  CONCURRENCY_LIMIT: 2, // Max simultaneous media uploads
} as const;

export const SYNC_CONSTANTS = {
  BATCH_SIZE: 25, // Max outbox items pushed per HTTP request
  PULL_LIMIT: 150, // Max records pulled per delta request
  MAX_RETRIES: 5, // Max retries before outbox status transitions to 'failed'
  PUSH_DEBOUNCE_MS: 1500, // Debounce window for reactive push triggers
  BACKOFF_BASE_MS: 2000, // Base exponential backoff delay on push errors
  BACKOFF_MAX_MS: 32000, // Max exponential backoff delay on push errors
  ABLY_MAX_AUTH_FAILURES: 3, // Circuit-breaker threshold for Ably auth failures
} as const;
