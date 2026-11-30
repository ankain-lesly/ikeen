# iKeen Sync Architecture Overhaul Plan

> **Status**: Phase 1 Complete — Ready for Phase 2  
> **Scope**: `@repo/types` (shared push/pull contracts), `@repo/utils` (shared `SYNC_CONSTANTS`), `apps/api` (Prisma `NoteBlock` index + `SyncService` / `FoldersService` / `NotesService` / `AblyService` surgical refactor), `apps/mobile` (`sync-events`, `outbox`, `sync-manager`, `seed`), and `apps/desktop` (`outbox`, `sync-manager`, `reminders`).  
> **Non-Goals**: No new tables, no SQL triggers, no new TS source files, `AuditService` untouched, Web REST endpoints untouched (deferred items tracked in `TODO.md`).

## Phase Progress Tracker

| Phase | Name | Status | Commit(s) | Primary Validation Gates (No-Build Fast Loop) |
| :--- | :--- | :--- | :--- | :--- |
| **Phase 0** | Shared Contracts, `SYNC_CONSTANTS` & `NoteBlock` Index | `DONE` | pending | `types check-types`, `utils check-types`, `api db:validate`, `api check-types`, `api lint` |
| **Phase 1** | Backend Push/Pull, LWW Guards & Ably Hardening (`apps/api`) | `DONE` | pending | `api test` (41/41 sync+folders+notes), `api check-types`, `api lint` |
| **Phase 2** | Mobile Outbox Debounce, Compaction, Cursor & Ably (`apps/mobile`) | `PENDING` | — | `mobile check-types` (`tsc --noEmit`), `mobile lint` |
| **Phase 3** | Desktop Sync Parity & Interval Reminder Fixes (`apps/desktop`) | `PENDING` | — | `desktop check-types` (`tsc --noEmit`), final E2E verification |

---

## Phase Validation Framework & Workflow

Every phase follows a strict, repeatable workflow before advancing:

1. **Strict Type Checking (Zero `any` regressions)**:
   - Shared types: `bunx tsc --project packages/types/tsconfig.json --noEmit`
   - Shared utils: `bunx tsc --project packages/utils/tsconfig.json --noEmit`
   - API (when touched): `bunx tsc --project apps/api/tsconfig.json --noEmit`
   - Mobile (when touched): `bunx tsc --project apps/mobile/tsconfig.json --noEmit`
   - Desktop (when touched): `bunx tsc --project apps/desktop/tsconfig.json --noEmit`
2. **Database Schema Validation (when `schema.prisma` is touched)**:
   - `cd apps/api && bunx prisma validate && bunx prisma generate`
   - After deploy: `bunx prisma migrate status` and `bunx prisma migrate diff --from-config-datasource --to-schema prisma/schema.prisma` → `No difference detected.`
3. **Automated Test Suite (Required per API Phase)**:
   - `cd apps/api && bunx vitest run src/modules/sync/sync.service.spec.ts --test-timeout=60000 --hook-timeout=60000`
4. **Lint Gate**:
   - `cd apps/api && bun run lint` (and mobile/desktop lint when touched) — 0 errors.
5. **Surgical Refactor Discipline**:
   - Zero new TS files; inject fixes directly into existing sync modules without rewriting working flows.
6. **Plan Sign-Off & Git Invariant (`AGENTS.md` §7)**:
   - Tick completed checkboxes in this plan at the end of each phase.
   - Never stage or commit code; leave edits unstaged in the working tree for user review.

---

## Core Architectural Invariants

1. **Zero `sync_logs` Runtime Usage (Table Preserved as Deprecated)**: `SyncLog` is marked `@deprecated` in `schema.prisma` and all runtime reads/writes (`isMutationProcessed`, `recordSyncLog`) are removed. Do **not** drop the table or `SyncEntity` enum in this overhaul.
2. **Server-Authoritative `updatedAt` Watermark**: Accepted sync upserts stamp `updatedAt = serverNow` (matching Prisma's `@updatedAt` on Web, Agent, MCP, and Share Fork). Incoming `clientUpdatedAt` is clamped to `<= serverNow` and checked via `<= existing.updatedAt` for LWW + retry idempotency (allowing same-ms `delete` on active rows).
3. **Per-Mutation Isolation (No 5s Monolithic Transaction)**: `SyncService.push()` processes groups in dependency order (`folders` → `notes` → `note_blocks` → `reminders`), compacts duplicate `id`s per group, and executes each group's distinct items in bounded concurrent chunks (`5` at a time via `Promise.allSettled`) returning `{ appliedIds, rejected[] }` so 1 bad item never poisons or rolls back a batch.
4. **Strict Tenant Ownership & FK Safety**: Every LWW upsert (`Folder`, `Note`, `NoteBlock`, `Reminder`) verifies `userId` ownership before updating; Reminder `noteId` is validated against owned notes; Mobile seeds generate per-install UUIDs instead of hardcoded IDs.
5. **Bounded Push & Realtime Traffic**: Mobile debounces reactive sync (`1500 ms`), clients compact duplicate `(entity, entityId)` rows before pushing, back off exponentially on errors (`2s → 32s`), filter Ably self-echoes via `originDeviceId`, route remote invalidations through `sync()`, and circuit-break Ably auth after 3 consecutive failures.
6. **Multi-Account & Pull Safety**: Pull cursor is user-scoped (`last_pulled_at:${userId}`), `pull()` uses a 2s overlap window (`updatedAt >= since - 2000ms`), `pull()` runs even when `push()` fails, and Desktop paginates using `SYNC_CONSTANTS.PULL_LIMIT`.

---

## Detailed Execution Plan — Phase 0: Shared Contracts, `SYNC_CONSTANTS` & `NoteBlock` Index (`DONE`)

**Objective**: Align shared sync payload/response types in `@repo/types`, align shared client constants in `@repo/utils`, add the missing `updatedAt` indexes on `NoteBlock`, and mark `SyncLog` deprecated in Prisma—with zero new TS files and zero new package dependencies.

### Step 0.1 — Shared Sync Contracts (`packages/types/src/sync.ts`)
- [x] Add optional `deviceId?: string` to `SyncPushPayload`.
- [x] Add `SyncMutationRejection`: `{ mutationId: string; id: string; entity: SyncEntityType; reason: string; retryable: boolean }`.
- [x] Extend `SyncPushResponse` with optional `appliedIds?: string[]` and `rejected?: SyncMutationRejection[]` (keeps existing clients backwards-compatible during rollout).

### Step 0.2 — Shared Client Sync Constants (`packages/utils/src/constants.ts`)
- [x] Update `SYNC_CONSTANTS`:
  - `BATCH_SIZE: 25`
  - `PULL_LIMIT: 150`
  - `MAX_RETRIES: 5`
  - `PUSH_DEBOUNCE_MS: 1500`
  - `BACKOFF_BASE_MS: 2000`
  - `BACKOFF_MAX_MS: 32000`
  - `ABLY_MAX_AUTH_FAILURES: 3`

### Step 0.3 — Prisma Schema & Index Migration (`apps/api/prisma/schema.prisma`)
- [x] On `model NoteBlock`: add `@@index([updatedAt])` and `@@index([noteId, updatedAt])`.
- [x] On `model SyncLog`: add `@deprecated` comment noting runtime usages are removed and table/enum are preserved for future review.
- [x] Run `cd apps/api && bunx prisma validate && bunx prisma generate`.
- [x] Created idempotent index-only SQL migration (`20261129134500_add_note_blocks_updated_at_index/migration.sql` using `CREATE INDEX IF NOT EXISTS`, matching the live production DB where both indexes already exist so `prisma migrate deploy` succeeds on both prod and fresh DBs).

### Step 0.4 — Phase 0 Verification Gate
- [x] `bunx tsc --project packages/types/tsconfig.json --noEmit` (0 errors)
- [x] `bunx tsc --project packages/utils/tsconfig.json --noEmit` (0 errors)
- [x] `cd apps/api && bunx prisma validate` (passes)
- [x] `bunx tsc --project apps/api/tsconfig.json --noEmit` (0 errors)
- [x] `cd apps/api && bun run lint` (0 warnings, 0 errors)

---

## Detailed Execution Plan — Phase 1: Backend Push/Pull, LWW Guards & Ably Hardening (`apps/api`) (`DONE`)

**Objective**: Eliminate `P2028` transaction timeouts, remove `sync_logs` from the push hot-path, fix silent offline-edit pull loss, enforce tenant ownership & interval reminder parity, and stop Ably `realtime-auth` loops.

### Step 1.1 — Push DTO Hardening (`apps/api/src/modules/sync/dto/sync-push.dto.ts`)
- [x] Add `@IsOptional() @IsString() deviceId?: string;` to `SyncPushDto`.
- [x] Add `@ValidateIf((_, value) => value !== null)` to nullable optional fields (`pinCode`, `deletedAt`, `folderId`, `summary`, `userId`, `noteId`, `repeatInterval`, `maxRepeats`, `notificationId`).

### Step 1.2 — Entity LWW Ownership, Server `updatedAt` & Interval Reminders (`folders.service.ts`, `notes.service.ts`)
- [x] Keep all 4 `upsert*WithLww` method signatures clean (zero `options` bags or extra parameters; compute `const serverNow = new Date()` internally). Extend return shape with optional `rejected?: { reason: string; retryable: boolean }`.
- [x] **`FoldersService.upsertWithLww`**: reject (`retryable: false`) if `existing.userId !== userId`; clamp `clientUpdatedAt <= serverNow`; skip if `clamped <= existing.updatedAt` (allowing same-ms `delete` on active row); write `updatedAt: serverNow`.
- [x] **`NotesService.upsertWithLww`**: reject (`retryable: false`) if `existing.userId !== userId`; clamped `<=` LWW guard; write `updatedAt: serverNow`.
- [x] **`NotesService.upsertBlockWithLww`**: include `note: { select: { userId: true } }` on `findUnique`; reject (`retryable: false`) if `existing.note.userId !== userId`; clamped `<=` LWW guard; write `updatedAt: serverNow` (keep existing `UnprocessableEntityException` on missing parent note—isolated per-item in `SyncService.push`).
- [x] **`NotesService.upsertReminderWithLww`**: return `rejected: { ..., retryable: false }` on cross-tenant mismatch; validate `targetNoteId` ownership (null out if missing to prevent `P2003`); clamped `<=` LWW guard; write `updatedAt: serverNow`; persist `repeatInterval`, `maxRepeats`, `repeatCount` on create and update.

### Step 1.3 — Sync Push & Pull Engine Refactor (`apps/api/src/modules/sync/sync.service.ts`)
- [x] Align local `SYNC_CONSTANTS` (`BATCH_SIZE: 25`, `PULL_LIMIT: 150`, `PULL_OVERLAP_MS: 2000`, `MAX_RETRIES: 5`, `PUSH_CONCURRENCY: 5`).
- [x] Delete `isMutationProcessed` and `recordSyncLog` (zero `sync_logs` queries).
- [x] Refactor `push(userId, dto)`:
  - Remove outer `this.prisma.$transaction(...)`.
  - For each group (`folders` → `notes` → `note_blocks` → `reminders`): compact duplicate `id`s (merging `changes` by ascending `updatedAt` and tracking folded `mutationIds`), then execute distinct items in chunks of `5` (`Promise.allSettled`) collecting `appliedIds` + `rejected[]`.
  - Pass `dto.deviceId` to `ablyService.publishInvalidation(userId, touchedEntities, dto.deviceId)`.
  - Include `reminders` count in `[Sync:Push:Received]` log.
- [x] Refactor `pull(userId, since)`:
  - Compute `effectiveSince = since ? new Date(Math.max(0, new Date(since).getTime() - SYNC_CONSTANTS.PULL_OVERLAP_MS)) : new Date(0)`.
  - Query all 4 entities with `updatedAt: { gte: effectiveSince }`, `take: SYNC_CONSTANTS.PULL_LIMIT`, `orderBy: { updatedAt: 'asc' }`.
  - Include `repeatInterval`, `maxRepeats`, `repeatCount` in serialized `reminders`.
  - Include `reminders` count in `[Sync:Pull:Success]` log.

### Step 1.4 — Ably Auth Time & Echo Origin Tag (`apps/api/src/modules/ably/ably.service.ts`)
- [x] Pass `{ queryTime: true }` to `this.ablyRest.auth.createTokenRequest(...)`.
- [x] Add optional `originDeviceId?: string` to `publishInvalidation` payload.

### Step 1.5 — Unit Tests & Phase 1 Verification Gate (`sync.service.spec.ts`)
- [x] Remove `syncLog` mocks; add unit tests for per-item isolation, duplicate-`id` compaction, `<=` retry idempotency + `serverNow` stamping, overlap-window `pull()`, interval reminder fields, and `originDeviceId` broadcast.
- [x] `cd apps/api && bunx vitest run src/modules/sync/sync.service.spec.ts src/modules/folders/folders.service.spec.ts src/modules/notes/notes.service.spec.ts` (3/3 files, 41/41 tests pass)
- [x] `bunx tsc --project apps/api/tsconfig.json --noEmit` (0 errors)
- [x] `cd apps/api && bun run lint` (0 warnings, 0 errors)

---

## Detailed Execution Plan — Phase 2: Mobile Client Sync Refactor (`apps/mobile`) (`DONE`)

**Objective**: Stop mobile push/pull storms, compact duplicate outbox rows, adopt per-item push acknowledgements + backoff, scope pull cursors per user, circuit-break Ably auth failures, and fix hardcoded seed IDs.

### Step 2.1 — Debounced Sync Trigger (`apps/mobile/src/lib/sync/sync-events.ts`)
- [x] Debounce `triggerSync()` by `SYNC_CONSTANTS.PUSH_DEBOUNCE_MS` (`1500 ms`).
- [x] Export `flushPendingSyncTrigger()` and `cancelPendingSyncTrigger()`.

### Step 2.2 — Outbox Hygiene (`apps/mobile/src/lib/sync/outbox.ts`)
- [x] Coalesce only into `status === 'pending'` rows (never mutate `failed` rows).
- [x] Clear stale `existingChanges` when coalescing `action === 'delete'` (matching Desktop).
- [x] Add `markOutboxRejectedPermanent(ids: string[], reason: string)`.
- [x] Re-enable `pruneStaleOutboxHistory()` (delete `'success'` rows older than 48h).

### Step 2.3 — Mobile Sync Manager & API Contract (`sync-api.ts`, `sync-manager.ts`)
- [x] Update `syncApi.push` return type to `Promise<SyncPushResponse>`.
- [x] Persist `device_id` in `sync_metadata`; attach `deviceId` to `syncApi.push(...)`.
- [x] Compact duplicate `(entity, entityId)` outbox rows before pushing; process `response.appliedIds` and `response.rejected` per item.
- [x] Add exponential backoff (`2s → 32s`) on push failures (reset on success, reconnect, or logout).
- [x] Scope pull cursor to `last_pulled_at:${user.id}`; replace hardcoded `250` with `SYNC_CONSTANTS.PULL_LIMIT`.
- [x] Decouple `push()` and `pull()` in `sync()` so push errors never starve pulls.
- [x] Ably `sync:invalidate`: ignore when `message.data?.originDeviceId === localDeviceId`, route through `this.sync()`, and add 3-strike auth/connection circuit breaker.
- [x] Call `flushPendingSyncTrigger()` on backgrounding/reconnect and `cancelPendingSyncTrigger()` on logout.

### Step 2.4 — Seed UUID Hygiene (`apps/mobile/src/db/seed.ts`)
- [x] Replace hardcoded folder/note IDs (`"project-re"`, `"quick-tips-note"`, etc.) with valid RFC 4122 UUIDv4 constants.

### Step 2.5 — Phase 2 Verification Gate
- [x] `bunx tsc --project apps/mobile/tsconfig.json --noEmit` (0 errors)
- [x] `cd apps/mobile && bun run lint` (0 errors on touched files)

---

## Detailed Execution Plan — Phase 3: Desktop Client Sync Parity & Reminder Fixes (`apps/desktop`) (`DONE`)

**Objective**: Bring Desktop outbox, sync manager, pagination, Ably handling, and interval reminders to full parity with Mobile and API.

### Step 3.1 — Desktop Outbox (`apps/desktop/src/lib/sync/outbox.ts`)
- [x] Coalesce only into `status === 'pending'` rows.
- [x] Add `markOutboxRejectedPermanent(ids: string[], reason: string)` and `pruneStaleOutboxHistory()` (48h `'success'` retention).

### Step 3.2 — Desktop Sync Manager (`apps/desktop/src/lib/sync/sync-manager.ts`)
- [x] Persist `device_id` in `sync_metadata`; send `deviceId` in `syncApi.push(...)`.
- [x] Direct resolution of `appliedMutationIds` and `rejected[]` per item via `outboxByMutationId` map.
- [x] Scope pull cursor to `last_pulled_at:${user.id}`; decouple `push()` and `pull()`; add multi-page delta pagination loop (`hasMore`, lowest truncated timestamp) using `SYNC_CONSTANTS.BATCH_SIZE`.
- [x] Ably `sync:invalidate`: ignore self-echo (`originDeviceId`), route through `this.sync()`, and add 3-strike auth/connection circuit breaker.
- [x] Call `pruneStaleOutboxHistory()` on `init()` via startup recovery.

### Step 3.3 — Desktop Interval Reminder Parity (`apps/desktop/src/lib/queries/reminders.ts`)
- [x] Persist & enqueue `repeatInterval`, `maxRepeats`, and `repeatCount` in `createReminder`, `updateReminder`, and `upsertReminderFromSync`.
- [x] Stamp `updatedAt: now` alongside `deletedAt: now` in `deleteReminder`.

### Step 3.4 — Phase 3 & Final Verification Gate
- [x] `bunx tsc --project apps/desktop/tsconfig.json --noEmit` (0 errors)
- [x] `bunx tsc --project packages/types/tsconfig.json --noEmit` (0 errors)
- [x] `bunx tsc --project packages/utils/tsconfig.json --noEmit` (0 errors)
- [x] `bunx tsc --project apps/api/tsconfig.json --noEmit` (0 errors)
- [x] `bunx tsc --project apps/mobile/tsconfig.json --noEmit` (0 errors)
- [x] `cd apps/api && bun --filter=@repo/api run test src/modules/sync/sync.service.spec.ts` (10/10 passed)
- [x] `bun run check-types` across all 8 workspaces (6/6 successful, 0 errors)
- [x] Confirm all working tree edits remain unstaged (`AGENTS.md` §7).
