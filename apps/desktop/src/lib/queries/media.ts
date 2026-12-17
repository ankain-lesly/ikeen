import { and, desc, eq, isNull } from "drizzle-orm";
import {
  mapNoteBlockMediaRowsToUserMedia,
  type UserMediaItem,
} from "@repo/types";
import { db } from "@/db/client";
import { noteBlocks, notes } from "@/db/schema";

/**
 * Offline-first local SQLite query returning every media item attached to active notes,
 * enriched with `noteId` and `noteTitle` for direct note navigation.
 */
export async function fetchLocalNoteMedia(): Promise<UserMediaItem[]> {
  const rows = await db
    .select({
      blockId: noteBlocks.id,
      content: noteBlocks.content,
      blockCreatedAt: noteBlocks.createdAt,
      noteId: notes.id,
      noteTitle: notes.title,
    })
    .from(noteBlocks)
    .innerJoin(notes, eq(noteBlocks.noteId, notes.id))
    .where(
      and(
        eq(noteBlocks.type, "media"),
        isNull(noteBlocks.deletedAt),
        isNull(notes.deletedAt),
      ),
    )
    .orderBy(desc(noteBlocks.createdAt));

  return mapNoteBlockMediaRowsToUserMedia(rows);
}
