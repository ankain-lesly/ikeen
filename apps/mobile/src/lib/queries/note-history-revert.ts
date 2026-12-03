import { eq } from 'drizzle-orm';
import type { AuditLog } from '@repo/types/audit';
import type { BlockType, ListItem, ListType, MediaItem } from '@repo/types/notes';
import { db } from '@/db/client';
import { noteBlocks } from '@/db/schema';
import type { UpdateNoteInput } from '@/lib/types/notes';
import type { UpdateBlockInput } from '@/lib/types/notes';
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

const REVERTIBLE_BLOCK_FIELDS = new Set([
  'type',
  'position',
  'content',
  'deletedAt',
]);

export function isFieldRevertible(
  resourceType: string | null | undefined,
  field: string,
): boolean {
  if (resourceType === 'note_block') {
    return REVERTIBLE_BLOCK_FIELDS.has(field);
  }
  return REVERTIBLE_NOTE_FIELDS.has(field);
}

function isListContentObject(
  val: unknown,
): val is {
  listType?: ListType;
  header?: string;
  footer?: string;
  content: ListItem[];
} {
  return (
    typeof val === 'object' &&
    val !== null &&
    !Array.isArray(val) &&
    'content' in val &&
    Array.isArray((val as { content?: unknown }).content)
  );
}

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
    if (!blockId) {
      throw new Error('Block ID is missing from history entry.');
    }

    // If reverting a block deletion (old deletedAt === null), clear deletedAt first
    if (
      validFields.includes('deletedAt') &&
      changes.deletedAt?.old === null
    ) {
      await db
        .update(noteBlocks)
        .set({ deletedAt: null, updatedAt: new Date().toISOString() })
        .where(eq(noteBlocks.id, blockId));
    }

    // If reverting back to a deleted state (old deletedAt was a timestamp)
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

    if (validFields.includes('type')) {
      const oldType = changes.type?.old;
      if (oldType === 'text' || oldType === 'list' || oldType === 'media') {
        blockPatch.type = oldType as BlockType;
      }
    }

    if (validFields.includes('position')) {
      const oldPos = changes.position?.old;
      if (typeof oldPos === 'number') {
        blockPatch.position = oldPos;
      }
    }

    if (validFields.includes('content')) {
      const oldContent = changes.content?.old;
      if (isListContentObject(oldContent)) {
        blockPatch.content = oldContent.content;
        if (oldContent.listType) blockPatch.listType = oldContent.listType;
        blockPatch.header = oldContent.header ?? undefined;
        blockPatch.footer = oldContent.footer ?? undefined;
      } else if (typeof oldContent === 'string') {
        blockPatch.content = oldContent;
      } else if (Array.isArray(oldContent)) {
        blockPatch.content = oldContent as ListItem[] | MediaItem[];
      }
    }

    // Persist block patch (and enqueue sync_outbox upsert + touch parent note)
    await updateBlock(blockId, blockPatch);
    triggerSync();
    return validFields.length;
  }

  // Note-level revert
  const notePatch: UpdateNoteInput = {};
  let hasPatchFields = false;

  for (const field of validFields) {
    const oldVal = changes[field]?.old;
    switch (field) {
      case 'title':
        notePatch.title = typeof oldVal === 'string' ? oldVal : '';
        hasPatchFields = true;
        break;
      case 'content':
        notePatch.content = typeof oldVal === 'string' ? oldVal : '';
        hasPatchFields = true;
        break;
      case 'tags':
        notePatch.tags = Array.isArray(oldVal)
          ? oldVal.filter((t): t is string => typeof t === 'string')
          : [];
        hasPatchFields = true;
        break;
      case 'folderId':
        notePatch.folderId = typeof oldVal === 'string' ? oldVal : null;
        hasPatchFields = true;
        break;
      case 'isPinned':
        notePatch.isPinned = Boolean(oldVal);
        hasPatchFields = true;
        break;
      case 'isArchived':
        notePatch.isArchived = Boolean(oldVal);
        hasPatchFields = true;
        break;
      case 'summary':
        notePatch.summary = typeof oldVal === 'string' ? oldVal : null;
        hasPatchFields = true;
        break;
      case 'deletedAt':
        if (oldVal === null || oldVal === undefined) {
          await restoreNote(noteId);
        } else {
          await softDeleteNote(noteId);
        }
        break;
    }
  }

  if (hasPatchFields) {
    await updateNote(noteId, notePatch);
  }

  triggerSync();
  return validFields.length;
}
