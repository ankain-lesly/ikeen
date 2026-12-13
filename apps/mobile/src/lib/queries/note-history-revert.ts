import { eq } from 'drizzle-orm';
import type { AuditLog } from '@repo/types/audit';
import type { BlockType, ListItem, ListType, MediaItem } from '@repo/types/notes';
import { db } from '@/db/client';
import { noteBlocks } from '@/db/schema';
import type { UpdateBlockInput, UpdateNoteInput } from '@/lib/types/notes';
import { restoreNote, softDeleteNote, updateNote } from './notes';
import { deleteBlock, updateBlock } from './note-blocks';
import { triggerSync } from '@/lib/sync/sync-events';

const REVERTIBLE_NOTE_FIELDS = new Set([
  'title',
  'content',
  'tags',
  'folderId',
  'isPinned',
  'isArchived',
  'summary',
  'deletedAt',
]);
const REVERTIBLE_BLOCK_FIELDS = new Set(['type', 'position', 'content', 'deletedAt']);

export function isFieldRevertible(resourceType: string | null | undefined, field: string): boolean {
  return resourceType === 'note_block'
    ? REVERTIBLE_BLOCK_FIELDS.has(field)
    : REVERTIBLE_NOTE_FIELDS.has(field);
}

const isListContentObject = (
  val: unknown,
): val is { listType?: ListType; header?: string; footer?: string; content: ListItem[] } =>
  typeof val === 'object' &&
  val !== null &&
  !Array.isArray(val) &&
  Array.isArray((val as { content?: unknown }).content);

const NOTE_FIELD_COERCERS: Record<string, (patch: UpdateNoteInput, oldVal: unknown) => void> = {
  title: (p, v) => (p.title = typeof v === 'string' ? v : ''),
  content: (p, v) => (p.content = typeof v === 'string' ? v : ''),
  tags: (p, v) => (p.tags = Array.isArray(v) ? v.filter((t): t is string => typeof t === 'string') : []),
  folderId: (p, v) => (p.folderId = typeof v === 'string' ? v : null),
  isPinned: (p, v) => (p.isPinned = Boolean(v)),
  isArchived: (p, v) => (p.isArchived = Boolean(v)),
  summary: (p, v) => (p.summary = typeof v === 'string' ? v : null),
};

/**
 * Applies selected old values from a history AuditLog entry directly to local Drizzle SQLite
 * (which enqueues sync_outbox mutations) and triggers a background sync.
 */
export async function applyNoteHistoryRevert({
  noteId,
  log,
  selectedFields,
}: {
  noteId: string;
  log: AuditLog;
  selectedFields: string[];
}): Promise<number> {
  const changes = log.changes ?? {};
  const validFields = selectedFields.filter(
    (field) =>
      Object.prototype.hasOwnProperty.call(changes, field) &&
      isFieldRevertible(log.resourceType, field),
  );
  if (validFields.length === 0) return 0;

  if (log.resourceType === 'note_block') {
    const blockId = log.resourceId;
    if (!blockId) throw new Error('Block ID is missing from history entry.');

    if (validFields.includes('deletedAt') && changes.deletedAt?.old === null) {
      await db
        .update(noteBlocks)
        .set({ deletedAt: null, updatedAt: new Date().toISOString() })
        .where(eq(noteBlocks.id, blockId));
    }

    if (
      validFields.includes('deletedAt') &&
      typeof changes.deletedAt?.old === 'string' &&
      validFields.length === 1
    ) {
      await deleteBlock(blockId);
      triggerSync();
      return 1;
    }

    const blockPatch: UpdateBlockInput = {};
    const oldType = changes.type?.old;
    if (validFields.includes('type') && (oldType === 'text' || oldType === 'list' || oldType === 'media')) {
      blockPatch.type = oldType as BlockType;
    }
    if (validFields.includes('position') && typeof changes.position?.old === 'number') {
      blockPatch.position = changes.position.old;
    }
    if (validFields.includes('content')) {
      const oldContent = changes.content?.old;
      if (isListContentObject(oldContent)) {
        blockPatch.content = oldContent.content;
        if (oldContent.listType) blockPatch.listType = oldContent.listType;
        blockPatch.header = oldContent.header ?? undefined;
        blockPatch.footer = oldContent.footer ?? undefined;
      } else if (typeof oldContent === 'string' || Array.isArray(oldContent)) {
        blockPatch.content = oldContent as string | ListItem[] | MediaItem[];
      }
    }

    await updateBlock(blockId, blockPatch);
    triggerSync();
    return validFields.length;
  }

  const notePatch: UpdateNoteInput = {};
  let hasPatchFields = false;

  for (const field of validFields) {
    const oldVal = changes[field]?.old;
    if (field === 'deletedAt') {
      await (oldVal == null ? restoreNote(noteId) : softDeleteNote(noteId));
    } else if (NOTE_FIELD_COERCERS[field]) {
      NOTE_FIELD_COERCERS[field](notePatch, oldVal);
      hasPatchFields = true;
    }
  }

  if (hasPatchFields) await updateNote(noteId, notePatch);
  triggerSync();
  return validFields.length;
}
