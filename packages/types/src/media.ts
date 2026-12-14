export type LibraryMediaKind = 'image' | 'video' | 'audio' | 'document' | 'other';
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

const DOCUMENT_MIME_TYPES = new Set([
  'application/pdf',
  'application/json',
  'application/msword',
  'application/vnd.ms-excel',
  'application/vnd.ms-powerpoint',
  'application/rtf',
  'application/csv',
  'application/xml',
  'application/vnd.oasis.opendocument.text',
  'application/vnd.oasis.opendocument.spreadsheet',
  'application/vnd.oasis.opendocument.presentation',
]);

export function classifyMediaKind(mimeType?: string | null): LibraryMediaKind {
  const normalized = (mimeType ?? '').toLowerCase().split(';')[0]?.trim() ?? '';
  if (normalized.startsWith('image/')) return 'image';
  if (normalized.startsWith('video/')) return 'video';
  if (normalized.startsWith('audio/')) return 'audio';
  if (
    normalized.startsWith('text/') ||
    normalized.startsWith('application/vnd.openxmlformats-officedocument.') ||
    DOCUMENT_MIME_TYPES.has(normalized)
  ) {
    return 'document';
  }
  return 'other';
}

export function formatFileSize(bytes?: number | null): string {
  if (!bytes || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(kb >= 100 ? 0 : 1)} KB`;
  const mb = kb / 1024;
  return `${mb.toFixed(mb >= 100 ? 0 : 1)} MB`;
}

export interface MediaDateSection {
  key: string;
  label: string;
  items: UserMediaItem[];
}

const SHORT_MONTHS = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
] as const;

/**
 * Groups media items into Smart Day sections (Today, Yesterday, "Dec 12", or "Nov 4, 2025")
 * while preserving the input order within each section.
 */
export function groupMediaByDate(items: UserMediaItem[]): MediaDateSection[] {
  if (items.length === 0) return [];

  const now = new Date();
  const todayKey = `${now.getFullYear()}-${now.getMonth()}-${now.getDate()}`;
  const yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
  const yesterdayKey = `${yesterday.getFullYear()}-${yesterday.getMonth()}-${yesterday.getDate()}`;
  const currentYear = now.getFullYear();

  const sections: MediaDateSection[] = [];
  const sectionMap = new Map<string, MediaDateSection>();

  for (const item of items) {
    const parsed = new Date(item.createdAt);
    const isValid = !Number.isNaN(parsed.getTime());

    let key = 'unknown';
    let label = 'Earlier';

    if (isValid) {
      const y = parsed.getFullYear();
      const m = parsed.getMonth();
      const d = parsed.getDate();
      key = `${y}-${m}-${d}`;

      if (key === todayKey) {
        label = 'Today';
      } else if (key === yesterdayKey) {
        label = 'Yesterday';
      } else if (y === currentYear) {
        label = `${SHORT_MONTHS[m]} ${d}`;
      } else {
        label = `${SHORT_MONTHS[m]} ${d}, ${y}`;
      }
    }

    let section = sectionMap.get(key);
    if (!section) {
      section = { key, label, items: [] };
      sectionMap.set(key, section);
      sections.push(section);
    }
    section.items.push(item);
  }

  return sections;
}

export interface LibraryFilterOption {
  key: LibraryFilter;
  label: string;
}

const FILTER_LABELS: Record<LibraryMediaKind, string> = {
  image: 'Images',
  video: 'Videos',
  audio: 'Audio',
  document: 'Documents',
  other: 'Other',
};

const FILTER_ORDER: LibraryMediaKind[] = ['image', 'video', 'audio', 'document', 'other'];

/**
 * Returns only the media filter tabs that exist in `items`.
 * Returns an empty array when fewer than 2 distinct kinds are present so the filter bar can be hidden.
 */
export function getAvailableMediaFilters(items: UserMediaItem[]): LibraryFilterOption[] {
  const present = new Set<LibraryMediaKind>();
  for (const item of items) {
    present.add(classifyMediaKind(item.mimeType));
    if (present.size === FILTER_ORDER.length) break;
  }

  if (present.size < 2) return [];

  const options: LibraryFilterOption[] = [{ key: 'all', label: 'All' }];
  for (const kind of FILTER_ORDER) {
    if (present.has(kind)) {
      options.push({ key: kind, label: FILTER_LABELS[kind] });
    }
  }
  return options;
}


