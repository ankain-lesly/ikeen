-- AlterTable
ALTER TABLE "scheduled_jobs" ADD COLUMN IF NOT EXISTS "conversationId" TEXT;

-- CreateIndex
CREATE INDEX IF NOT EXISTS "scheduled_jobs_conversationId_idx" ON "scheduled_jobs"("conversationId");

-- AddForeignKey
ALTER TABLE "scheduled_jobs" ADD CONSTRAINT "scheduled_jobs_conversationId_fkey" FOREIGN KEY ("conversationId") REFERENCES "chat_conversations"("id") ON DELETE SET NULL ON UPDATE CASCADE;
