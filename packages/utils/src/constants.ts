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

export const CHAT_ATTACHMENT_LIMITS = {
  MAX_ATTACHMENTS_PER_MESSAGE: 4,
  MAX_IMAGE_BYTES: 8 * 1024 * 1024,
  MAX_PDF_BYTES: 10 * 1024 * 1024,
  MAX_AUDIO_BYTES: 8 * 1024 * 1024,
  MAX_TEXT_BYTES: 200 * 1024,
  MAX_AUDIO_DURATION_SEC: 180,
} as const;

export type ChatAttachmentKind = 'image' | 'audio' | 'pdf' | 'text';

const ALLOWED_IMAGE_MIMES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/gif',
  'image/heic',
  'image/heif',
]);

const ALLOWED_AUDIO_MIMES = new Set([
  'audio/mp4',
  'audio/m4a',
  'audio/x-m4a',
  'audio/mpeg',
  'audio/mp3',
  'audio/wav',
  'audio/x-wav',
  'audio/ogg',
  'audio/aac',
  'audio/x-aac',
  'audio/flac',
]);

const ALLOWED_TEXT_MIMES = new Set([
  'text/plain',
  'text/markdown',
  'text/csv',
  'application/json',
]);

export function classifyChatAttachmentKind(
  mediaType?: string | null,
): ChatAttachmentKind | null {
  const mime = mediaType?.trim().toLowerCase().split(';')[0] ?? '';
  if (!mime) return null;
  if (ALLOWED_IMAGE_MIMES.has(mime)) return 'image';
  if (ALLOWED_AUDIO_MIMES.has(mime)) return 'audio';
  if (mime === 'application/pdf') return 'pdf';
  if (ALLOWED_TEXT_MIMES.has(mime) || mime.startsWith('text/')) return 'text';
  return null;
}

export function getChatAttachmentMaxBytes(kind: ChatAttachmentKind): number {
  switch (kind) {
    case 'image':
      return CHAT_ATTACHMENT_LIMITS.MAX_IMAGE_BYTES;
    case 'audio':
      return CHAT_ATTACHMENT_LIMITS.MAX_AUDIO_BYTES;
    case 'pdf':
      return CHAT_ATTACHMENT_LIMITS.MAX_PDF_BYTES;
    case 'text':
      return CHAT_ATTACHMENT_LIMITS.MAX_TEXT_BYTES;
  }
}
