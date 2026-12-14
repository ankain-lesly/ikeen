export type LibraryMediaKind = 'image' | 'audio' | 'file';
export type LibraryFilter = 'all' | LibraryMediaKind;

export interface UserMediaItem {
  id: string;
  clientUserId?: string;
  filename: string;
  originalFilename?: string;
  url: string;
  mimeType: string;
  size: number;
  status: string;
  createdAt: string;
}

export interface UserMediaMeta {
  currentPage: number;
  lastPage: number;
  perPage: number;
  total: number;
}

export interface UserMediaResponse {
  ok: boolean;
  data: UserMediaItem[];
  meta?: UserMediaMeta;
}

export function classifyMediaKind(mimeType?: string | null): LibraryMediaKind {
  const normalized = (mimeType ?? '').toLowerCase();
  if (normalized.startsWith('image/')) return 'image';
  if (normalized.startsWith('audio/')) return 'audio';
  return 'file';
}

export function formatFileSize(bytes?: number | null): string {
  if (!bytes || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(kb >= 100 ? 0 : 1)} KB`;
  const mb = kb / 1024;
  return `${mb.toFixed(mb >= 100 ? 0 : 1)} MB`;
}
