-- CreateIndex
CREATE INDEX IF NOT EXISTS "note_blocks_updatedAt_idx" ON "note_blocks"("updatedAt");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "note_blocks_noteId_updatedAt_idx" ON "note_blocks"("noteId", "updatedAt");
