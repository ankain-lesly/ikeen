export const LIBRARY_MEDIA_KINDS = ['image', 'video', 'audio', 'document', 'other'] as const;
export type LibraryMediaKind = (typeof LIBRARY_MEDIA_KINDS)[number];
export type LibraryFilter = 'all' | LibraryMediaKind;
export type LibraryScope = 'notes' | 'generated' | 'chat';
export const MEDIA_FOLDER_FILTERS = ['generated', 'chat', 'notes', 'backgrounds'] as const;
export type MediaFolderFilter = (typeof MEDIA_FOLDER_FILTERS)[number];

export interface UserMediaQueryParams {
  page?: number;
  limit?: number;
  folder?: MediaFolderFilter;
  type?: LibraryMediaKind;
  tags?: string[];
}

export interface UserMediaItem {
  id: string;
  clientUserId?: string;
  filename: string;
  originalFilename?: string;
  url: string;
  localUri?: string;
  mimeType: string;
  size: number;
  status: string;
  createdAt: string;
  folder?: string;
  tags?: string[];
  noteId?: string;
  noteTitle?: string;
  caption?: string;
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

export type UserMediaCounts = Record<LibraryMediaKind, number>;

export interface UserMediaSummary {
  total: number;
  counts: UserMediaCounts;
}

export interface UserMediaSummaryResponse {
  ok: boolean;
  data: UserMediaSummary;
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
  document: 'Docs',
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

export function getAvailableMediaFiltersFromSummary(
  counts: UserMediaCounts,
): LibraryFilterOption[] {
  const activeKinds = FILTER_ORDER.filter((kind) => (counts[kind] ?? 0) > 0);
  if (activeKinds.length < 2) return [];

  return [
    { key: 'all', label: 'All' },
    ...activeKinds.map((kind) => ({ key: kind, label: FILTER_LABELS[kind] })),
  ];
}

export interface NoteBlockMediaRow {
  blockId: string;
  content: string;
  blockCreatedAt: string;
  noteId: string;
  noteTitle: string | null;
}

interface RawBlockMediaItem {
  id?: string;
  mediaType?: 'image' | 'audio' | 'file';
  url?: string;
  localUri?: string;
  name?: string;
  caption?: string;
  metadata?: {
    mimeType?: string;
    size?: number;
  };
}

function inferMimeFromBlockMedia(item: RawBlockMediaItem): string {
  const explicit = item.metadata?.mimeType?.trim();
  if (explicit) return explicit;
  const name = (item.name || item.url || item.localUri || '').toLowerCase();
  if (item.mediaType === 'image') return 'image/jpeg';
  if (item.mediaType === 'audio') return 'audio/m4a';
  if (/\.(mp4|mov|m4v|webm|mkv|avi|3gp)(?:[?#]|$)/.test(name)) return 'video/mp4';
  if (/\.pdf(?:[?#]|$)/.test(name)) return 'application/pdf';
  return 'application/octet-stream';
}

/**
 * Pure mapper converting local SQLite `note_blocks` (type='media') rows joined with `notes`
 * into `UserMediaItem[]` enriched with `noteId`, `noteTitle`, and `caption`.
 */
export function mapNoteBlockMediaRowsToUserMedia(
  rows: readonly NoteBlockMediaRow[],
  options?: { preferLocalUri?: boolean },
): UserMediaItem[] {
  if (!rows || rows.length === 0) return [];
  const preferLocal = options?.preferLocalUri ?? false;
  const result: UserMediaItem[] = [];

  for (const row of rows) {
    let parsed: RawBlockMediaItem[] = [];
    try {
      const raw = JSON.parse(row.content);
      if (Array.isArray(raw)) parsed = raw as RawBlockMediaItem[];
    } catch {
      continue;
    }

    for (const m of parsed) {
      const uri = preferLocal ? m.localUri || m.url : m.url || m.localUri;
      if (!uri) continue;
      result.push({
        id: m.id || `${row.blockId}-${result.length}`,
        filename: m.name || 'media',
        originalFilename: m.name || 'media',
        url: m.url || uri,
        localUri: m.localUri,
        mimeType: inferMimeFromBlockMedia(m),
        size: typeof m.metadata?.size === 'number' ? m.metadata.size : 0,
        status: m.url ? 'synced' : 'local',
        createdAt: row.blockCreatedAt,
        noteId: row.noteId,
        noteTitle: row.noteTitle || 'Untitled note',
        caption: m.caption,
      });
    }
  }

  return result;
}


