-- DropForeignKey
ALTER TABLE "sync_logs" DROP CONSTRAINT IF EXISTS "sync_logs_userId_fkey";

-- DropTable
DROP TABLE IF EXISTS "sync_logs";

-- DropEnum
DROP TYPE IF EXISTS "SyncEntity";
