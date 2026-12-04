# Implementation Plan: Vercel ikeen-api Runtime ERROR Logs Remediation

## Executive Summary
Investigation of the recent runtime logs for **`ikeen-api`** on Vercel (`prj_TGXT6mBV0TRH9np9YaUcF2mae5Qo` on deployment `dpl_7ig4jVxqC9wmyt4CjPjQZJ1VdZ6H`) identified **4 explicit ERROR events** occurring on `POST /api/v1/sync/push` that return HTTP 500 Internal Server Error.

These 4 explicit ERROR log events correspond to 4 repeated client push sync attempts:
1. **`2026-11-28T20:56:11.279Z`** (`req=7jpl5-1795899370767-b757bf609164`) - `POST /api/v1/sync/push 500`
2. **`2026-11-28T20:56:12.197Z`** (`req=dzp7t-1795899371762-76691a75646b`) - `POST /api/v1/sync/push 500`
3. **`2026-11-28T21:00:00.296Z`** (`req=v99vx-1795899596505-ce48307f19ce`) - `POST /api/v1/sync/push 500`
4. **`2026-11-28T21:32:52.040Z`** (`req=g4dtb-1795901571415-398778f057eb`) - `POST /api/v1/sync/push 500`

---

## Log Anatomy: The 4 ERROR Log Targets

Each failed request emits 4 distinct `[ERROR]` log lines within the NestJS execution pipeline:

### Log 1: Domain Service Error (`[SyncService] [Sync:Push:Error]`)
```text
[Nest] 8  -  11/28/2026, 9:32:52 PM   ERROR [SyncService] [Sync:Push:Error] userId=098418f2-4c63-4547-8c0f-3595e52c9684: 
Invalid `prisma.syncLog.create()` invocation:

Invalid input value: invalid input value for enum "SyncEntity": "note_blocks"
```

### Log 2: Prisma Client Adapter Exception (`[SyncService] PrismaClientKnownRequestError`)
```text
[Nest] 8  -  11/28/2026, 9:32:52 PM   ERROR [SyncService] PrismaClientKnownRequestError: 
Invalid `prisma.syncLog.create()` invocation:

Invalid input value: invalid input value for enum "SyncEntity": "note_blocks"
    at vn.handleRequestError (/var/task/node_modules/.bun/@prisma+client@7.10.0.../client.js:65:8643)
    at async SyncService.recordSyncLog (/vercel/path0/apps/api/src/modules/sync/sync.service.ts:73:5)
    at async SyncService.processMutations (/vercel/path0/apps/api/src/modules/sync/sync.service.ts:116:9)
    at async SyncService.push (/vercel/path0/apps/api/src/modules/sync/sync.service.ts:137:7) {
  code: 'P2007',
  meta: {
    modelName: 'SyncLog',
    driverAdapterError: DriverAdapterError: invalid input value for enum "SyncEntity": "note_blocks"
  }
}
```

### Log 3: NestJS Unhandled Exceptions Handler (`[ExceptionsHandler]`)
```text
[Nest] 8  -  11/28/2026, 9:32:52 PM   ERROR [ExceptionsHandler] PrismaClientKnownRequestError: 
Invalid `prisma.syncLog.create()` invocation:

Invalid input value: invalid input value for enum "SyncEntity": "note_blocks"
```

### Log 4: HTTP Request Logging Interceptor (`[HTTP] POST /api/v1/sync/push 500`)
```text
[Nest] 8  -  11/28/2026, 9:32:52 PM   ERROR [HTTP] POST /api/v1/sync/push 500 +268ms - 127.0.0.1
```

---

## Root Cause Analysis

### 1. Database Schema Divergence (Enum `SyncEntity`)
In [apps/api/prisma/schema.prisma](file:///c:/Users/Dev%20Lee/Documents/@DevLee/mobile/ikeen/apps/api/prisma/schema.prisma):
```prisma
enum SyncEntity {
  folders
  notes
  note_blocks
  reminders
}
```

In the initial migration (`20260920133522_add_sync_modules/migration.sql`), the PostgreSQL type was created as:
```sql
CREATE TYPE "SyncEntity" AS ENUM ('folders', 'notes');
```

The migration `20261019173450_add_note_blocks_schema/migration.sql` was created to add `'note_blocks'`:
```sql
ALTER TYPE "SyncEntity" ADD VALUE 'note_blocks';
```
And `20261109180200_add_reminder_schema/migration.sql` added `'reminders'`:
```sql
ALTER TYPE "SyncEntity" ADD VALUE 'reminders';
```

**The Breakdown**:
The production PostgreSQL database backing Vercel `ikeen-api` **never received these `ALTER TYPE` migration statements**.
When the mobile/web client pushes a block mutation via `POST /api/v1/sync/push`:
1. `SyncService.push()` calls `processMutations(userId, 'note_blocks', dto.note_blocks, ...)` in [sync.service.ts](file:///c:/Users/Dev%20Lee/Documents/@DevLee/mobile/ikeen/apps/api/src/modules/sync/sync.service.ts#L160).
2. The block is upserted, and `recordSyncLog` is called to insert into `sync_logs` with `entity: 'note_blocks'`.
3. PostgreSQL rejects `'note_blocks'` because it is not in the database's `SyncEntity` enum type.
4. The database throws `P2007: invalid input value for enum "SyncEntity": "note_blocks"`.
5. The entire Prisma `$transaction` rolls back, returning `500 Internal Server Error`.
6. The client's outbox remains un-synced, retrying periodically and logging the same 4 ERROR lines.

### 2. Missing Automated Migration Pipeline in Vercel
In [apps/api/vercel.json](file:///c:/Users/Dev%20Lee/Documents/@DevLee/mobile/ikeen/apps/api/vercel.json), the build only compiles `src/main.ts` with `@vercel/node`. Neither Vercel deployment hooks nor GitHub actions run `prisma migrate deploy` automatically against the production database when migrations are merged.

---

## Phased Remediation Plan

### Phase 1: Immediate Database Migration & Enum Hotfix (Critical)
**Goal**: Immediately unblock the production sync engine and stop all 4 ERROR logs.

1. **Apply Missing Migrations to Production Database**:
   Run the Prisma migration deploy command with production `DATABASE_URL`:
   ```bash
   bun --filter=@repo/api run db:deploy
   ```
   *(Or run the SQL statements directly if `ALTER TYPE ... ADD VALUE` cannot run in a multi-statement transaction in PostgreSQL)*:
   ```sql
   ALTER TYPE "SyncEntity" ADD VALUE IF NOT EXISTS 'note_blocks';
   ALTER TYPE "SyncEntity" ADD VALUE IF NOT EXISTS 'reminders';
   ALTER TYPE "ReminderRepeat" ADD VALUE IF NOT EXISTS 'interval';
   ```
2. **Verify Pending Migrations**:
   Confirm all migrations from `20261019173450_add_note_blocks_schema` through `20261126093801_add_note_shares` are applied in `_prisma_migrations`.

---

### Phase 2: SyncService Fault Tolerance & Defensive Idempotency (High)
**Goal**: Prevent idempotency/audit log insertion errors from aborting successful user data persistence.

1. **Resilient `recordSyncLog`**:
   In [apps/api/src/modules/sync/sync.service.ts](file:///c:/Users/Dev%20Lee/Documents/@DevLee/mobile/ikeen/apps/api/src/modules/sync/sync.service.ts#L67-L84):
   - Wrap `recordSyncLog` with error handling or type assertion so that an auditing schema issue logs a warning instead of failing the entire user mutation transaction.
   - Example:
     ```ts
     try {
       await tx.syncLog.create({
         data: {
           userId,
           mutationId: mutation.mutationId,
           entity: entity as any,
           entityId: mutation.id,
           action: mutation.action,
           version: mutation.version ?? 1,
           status: 'applied',
         },
       });
     } catch (err) {
       this.logger.error(`Failed to record sync log for ${entity} ${mutation.id}:`, err);
       // Ensure transaction safety or graceful fallback
     }
     ```

---

### Phase 3: Automated Migration in Build / CI/CD (Medium)
**Goal**: Guarantee future schema additions (`enums`, new tables) are automatically deployed before application code goes live.

1. **Add `db:deploy` to Build Pipeline**:
   In [apps/api/package.json](file:///c:/Users/Dev%20Lee/Documents/@DevLee/mobile/ikeen/apps/api/package.json):
   Update the build or release script so Vercel executes `prisma migrate deploy && prisma generate` during deployment.
2. **Add Pre-flight Verification**:
   Add a health check endpoint `/api/v1/health/db` that checks enum definitions and connection health.

---

### Phase 4: Production Verification & Outbox Drain (Verification)
**Goal**: Verify client sync succeeds and error logs cease.

1. Trigger `POST /api/v1/sync/push` with sample `note_blocks` payload.
2. Confirm HTTP response is `200 OK` with `{ success: true }`.
3. Check Vercel runtime logs for `ikeen-api` and confirm 0 occurrences of `[Sync:Push:Error]`.
4. Ensure the client's outbox drained successfully.
