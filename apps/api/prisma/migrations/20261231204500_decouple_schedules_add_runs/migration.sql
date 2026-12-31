-- DropForeignKey
ALTER TABLE "scheduled_jobs" DROP CONSTRAINT IF EXISTS "scheduled_jobs_conversationId_fkey";

-- DropIndex
DROP INDEX IF EXISTS "scheduled_jobs_conversationId_idx";

-- AlterTable
ALTER TABLE "scheduled_jobs" DROP COLUMN IF EXISTS "conversationId";

-- CreateTable
CREATE TABLE "scheduled_job_runs" (
    "id" TEXT NOT NULL,
    "jobId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "title" VARCHAR(120) NOT NULL,
    "content" TEXT NOT NULL,
    "status" VARCHAR(20) NOT NULL DEFAULT 'completed',
    "error" TEXT,
    "isRead" BOOLEAN NOT NULL DEFAULT false,
    "readAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "scheduled_job_runs_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "scheduled_job_runs_userId_isRead_createdAt_idx" ON "scheduled_job_runs"("userId", "isRead", "createdAt");

-- CreateIndex
CREATE INDEX "scheduled_job_runs_jobId_createdAt_idx" ON "scheduled_job_runs"("jobId", "createdAt");

-- AddForeignKey
ALTER TABLE "scheduled_job_runs" ADD CONSTRAINT "scheduled_job_runs_jobId_fkey" FOREIGN KEY ("jobId") REFERENCES "scheduled_jobs"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "scheduled_job_runs" ADD CONSTRAINT "scheduled_job_runs_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
