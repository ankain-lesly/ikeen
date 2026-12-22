# Implementation Checklists

Grouped by todo topic / issue for clearer tracking and context.

> **Date rules (strict):**
> - Every feature / checklist starts on its own dated section. The date in the section header is the day it was **created**.
> - A section may only be updated when continuing the **same** checklist progress.
> - If work resumes on a **different day**, the section header date is updated to that day (the in-progress date) — never silently edited.
> - A brand-new feature always opens a new section with today's date, even if an older section exists.

---

## ⏱️ Periodic & Clock Interval Reminders Integration — 2026-11-25
* **Status**: Completed
* **Scope**: Enables clock-interval-based recurring reminders (e.g. every minute, 1 hour, 2 hours, 4 hours, or arbitrary custom duration parsed to seconds) without UI templates or presets. Adds dedicated `'interval'` repeat type, native system clock time picker parsing, interval clamping (60s min, 86,400s max), maximum repetition cap (`maxRepeats`, default 10, range 1–100) to protect device battery life, automatic progression & termination reconcilers, and dual-mode (`[Calendar]` vs `[Interval]`) interfaces across Mobile and Desktop.

- [x] Shared Data Architecture & Calculations (`@repo/types`, `@repo/utils`):
  - [x] Added `'interval'` to `ReminderRepeat` union in `@repo/types/reminders.ts`.
  - [x] Added `repeatInterval` (number | null), `maxRepeats` (number | null), and `repeatCount` (number) to `Reminder` and `CreateReminderInput`/`UpdateReminderInput`.
  - [x] Implemented `parseClockToSeconds(hours, minutes)` with strict 60s minimum (iOS `UNTimeIntervalNotificationTrigger` invariant) and 86,400s (24h) maximum clamping.
  - [x] Implemented `formatIntervalSeconds(seconds)` producing human-readable duration strings (e.g. `1 min`, `1 hr`, `2 hrs 30 mins`).
  - [x] Implemented `reconcileIntervalOccurrence(dueAt, repeatInterval, maxRepeats, repeatCount, now)` calculating future timestamps and sequence exhaustion (`isExhausted = repeatCount >= maxRepeats`).
  - [x] Updated `computeNextDueAt` and `formatReminderDisplay` to support `interval` recurrence and chips.
- [x] Multi-Platform Database Schemas & Migrations (`Mobile SQLite`, `Desktop SQLite`, `Prisma Postgres`):
  - [x] Mobile Drizzle: Updated `apps/mobile/src/db/schema.ts` with `repeat: interval`, `repeatInterval`, `maxRepeats`, `repeatCount`.
  - [x] Desktop Drizzle: Updated `apps/desktop/src/db/schema.ts` with matching columns and `runStartupMigrations` additive migration statements.
  - [x] Backend Prisma: Updated `apps/api/prisma/schema.prisma` with `ReminderRepeat.interval`, `repeatInterval`, `maxRepeats`, `repeatCount`.
  - [x] Backend DTO & Tools: Updated `SyncPushDto` validation and AI Agent tool schemas (`reminders.tool-definitions.ts`).
- [x] Mobile Native Notification & Reconciler (`notification.service.ts`, `reminders.ts`):
  - [x] Added `TIME_INTERVAL` trigger branch with `{ seconds: reminder.repeatInterval, repeats: true }` when `repeatCount < maxRepeats`.
  - [x] Hardened `catchupAndReconcileRecurringReminders` to advance interval timestamps and mark `isCompleted = true` upon reaching `maxRepeats`.
  - [x] Updated `toggleReminderCompleted` to advance interval count or complete once exhausted.
- [x] Mobile UI Parity (`reminder-sheet.tsx`, `note-reminders-section.tsx`, `note-card.tsx`):
  - [x] Segmented mode switcher: Toggle between `[ Calendar ]` and `[ Interval (Periodic) ]`.
  - [x] Interval clock picker: Native time picker (`HH:MM`) parsing directly into seconds via `parseClockToSeconds`.
  - [x] Max repeats stepper: Range 1–100 with minus/plus controls and developer explanation notes.
  - [x] Encapsulated `note-reminders-section.tsx` and `note-card.tsx` passing interval fields through `formatReminderDisplay` and `ReminderSheet`.
- [x] Desktop Parity (`ReminderDialog.tsx`, `EditorPane.tsx`, `NoteCardItem.tsx`):
  - [x] Segmented mode switcher: `[ Calendar ]` vs `[ Interval (Periodic) ]`.
  - [x] Interval duration time picker (`type="time"`) and max repeats number input.
  - [x] Updated `formatReminderDisplay` integrations across cards and editor toolbar.
- [x] End-to-End Verification & Type Checking:
  - [x] `@repo/types`: 0 errors (Passed)
  - [x] `@repo/utils`: 0 errors (Passed)
  - [x] `@repo/mobile`: 0 errors (Passed)
  - [x] `@repo/desktop`: 0 errors (Passed)
  - [x] `@repo/api`: 0 errors (Passed)

---

## 🔁 Reminders Recurrence Engine & Universal Display Parity — 2026-11-25
* **Status**: Completed
* **Scope**: Complete the true recurring reminder alert flow and universal display across Mobile and Desktop. Adds native OS recurring notification triggers (`DAILY`, `WEEKLY`, `MONTHLY`, `YEARLY`), automatic database catchup on app launch and foregrounding, shared date/recurrence calculations in `@repo/utils`, and recurring visual indicators (`RotateCw`/`RotateCcw`) and formatted time previews across note cards, editor toolbars, bottom canvas pills, and reminder dialogs.

- [x] Shared Recurrence Calculation & Formatting (`@repo/utils/reminders.ts`):
  - [x] Implemented `computeNextDueAt` for single-step recurrence advancement (+1 day, +1 week, +1 month, +1 year).
  - [x] Implemented `getNextOccurrence` for multi-step catchup forward until `dueAt > now`.
  - [x] Implemented `formatReminderDisplay` returning unified `{ text, chipLabel, isOverdue, isRepeating, repeatLabel }`.
  - [x] Exported reminders module via `@repo/utils` entrypoints and rebuilt utils dist.
- [x] Mobile Native Recurring Notification Triggers (`notification.service.ts`):
  - [x] Configured native OS alarm triggers: `DAILY` ({ hour, minute }), `WEEKLY` ({ weekday, hour, minute }), `MONTHLY` ({ day, hour, minute }), `YEARLY` ({ day, month, hour, minute }), and `DATE` (1-shot fallback).
- [x] Mobile Database Catchup Reconciler (`reminders.ts`, `_layout.tsx`):
  - [x] Added `catchupAndReconcileRecurringReminders()` scanning active recurring reminders where `dueAt <= now && !isCompleted`.
  - [x] Invoked automatically on initial launch after migrations and subscribed to `AppState.change` foreground events.
- [x] Mobile UI Display Parity (`note-card.tsx`, `note-editor.tsx`, `reminder-sheet.tsx`):
  - [x] Note Cards: Integrated `formatReminderDisplay` and `RotateCw` icon in both Grid and List card variants with overdue color differentiation.
  - [x] Note Editor: Extracted dedicated `NoteRemindersSection` (`note-reminders-section.tsx`) to prevent overloading `NoteEditor`. Renders all non-deleted reminders for the note with interactive completion toggles, overdue/repeat visual cues, add reminder trigger, and self-encapsulated `ReminderSheet`.
  - [x] Reminder Sheet: Updated `formatScheduledSummary()` with friendly repeat descriptions (e.g. `Rings every day at 09:00 AM (First: Today)`).
- [x] Desktop UI Display Parity (`NoteCardItem.tsx`, `EditorPane.tsx`, `ReminderDialog.tsx`):
  - [x] NoteCardItem: Added `reminderRepeat` prop and integrated `formatReminderDisplay` with `RotateCcw` icon.
  - [x] EditorPane: Tracked `repeat` on `activeReminder` and displayed full recurrence description in the toolbar tooltip.
  - [x] ReminderDialog: Added live next occurrence preview under repeat dropdown.

---

## 🔔 Reminders System Remediation & Hardening — 2026-11-22
* **Status**: Completed
* **Scope**: End-to-end validation, remediation, and hardening of the Reminders system across Mobile, Desktop, and Backend. Eliminates stale date sync issues, cleans up debug UI artifacts, adds dynamic overdue styling and revalidation, renders active reminders in note editor footer, resolves desktop timezone drift, enables periodic desktop notification dispatch, introduces recurrence cycle progression, and hardens multi-tenant isolation.

- [x] Mobile UI & UX Hardening (`reminder-sheet.tsx`, `note-card.tsx`, `note-editor.tsx`):
  - [x] Removed commented-out redundant `useEffect` and cleaned up debug `backgroundColor: "red"` / `padding: 5` on `RNHostView`.
  - [x] Overdue visual state & reactive revalidation: Added `bg-red-500/10 border-red-500/25 text-red-500` chip styling when `new Date(dueAt).getTime() < Date.now()`; updating overdue reminders to future dates revalidates styling back to primary theme.
  - [x] Active reminder footer in editor: Added bottom reminder pill in `NoteEditor` below note content/blocks with formatted time & repeat interval; tapping opens `ReminderSheet`.
  - [x] Cold-start notification deep-linking: Added `Notifications.getLastNotificationResponseAsync()` in `apps/mobile/src/app/_layout.tsx` to handle direct taps from system tray when the app is killed.
- [x] Mobile Query & Recurrence Logic (`reminders.ts`, `notes.ts`):
  - [x] Recurrence progression (`computeNextDueAt`): Completing a recurring reminder automatically rolls `dueAt` forward (+1 day, +1 week, +1 month, +1 year) and reschedules native notifications.
  - [x] Synced notification ID persistence: Updated `updateReminder` to persist scheduled notification IDs directly in SQLite.
  - [x] Multi-tenant isolation: Scoped `options.remindersOnly` subquery with `ownerCondition(reminders.userId, userId)`.
- [x] Desktop Parity & Timezone Drift Repair (`ReminderDialog.tsx`):
  - [x] Timezone drift fix: Replaced `toISOString().split('T')[0]` with `formatLocalDateInput(d)` using local calendar components (`getFullYear()`, `getMonth() + 1`, `getDate()`) to prevent ±1 day shifts in non-UTC timezones.
  - [x] Cleaned up legacy ad-hoc polling logic; tracked native Tauri background notification scheduler in `TODO.md`.
- [x] Backend Multi-Tenant Security (`notes.service.ts`):
  - [x] Added strict ownership verification in `upsertReminderWithLww` (`if (existing && existing.userId !== userId) return { applied: false, reminderId: r.id }`).

---
* **Status**: Completed
* **Scope**: Dedicated distraction-free workspace for rapid idea dumping, draft outlines, and interactive checklists. Leverages canonical cross-device tag (`tags: ["scratchpad"]`) and archived isolation (`isArchived: true`) so that scratchpad notes never clutter the active notes feed while retaining 100% of SQLite persistence and bi-directional cloud sync across Mobile and Desktop.

- [x] Shared Scratchpad Utilities (`@repo/utils`): Canonical `SCRATCHPAD_TAG`, `isScratchpadNote`, `formatScratchpadTags`, and `removeScratchpadTag`.
- [x] Mobile State & Reactive Resolver (`settings-store.ts`, `useLiveScratchpadNote`):
  - [x] Persistent `scratchpadNoteId` in `AsyncStorage` via `useSettingsStore`.
  - [x] Cross-device discovery via `useLiveScratchpadNote` resolving tagged notes without duplicate creation.
  - [x] Actions: `createScratchpad`, `assignExistingNote`, `detachScratchpad`, `resetScratchpad`.
- [x] Mobile UI Surfaces (`scratchpad.tsx`, `scratchpad-editor.tsx`, `scratchpad-note-picker-sheet.tsx`):
  - [x] Mobile drawer navigation link to `/scratchpad` with `StickyNote` icon.
  - [x] Uninitialized setup hero card with "Create Scratchpad Note" and "Choose Existing Note" actions.
  - [x] Streamlined block editor dedicated to content, titles, and 1-tap checklist and section additions.
  - [x] Options menu sheet to change note, move note to All Notes, or reset scratchpad.
- [x] Desktop State & UI Integration (`use-notes-store.ts`, `AppSidebar.tsx`, `ScratchpadPickerModal.tsx`, `App.tsx`):
  - [x] Desktop sidebar navigation item for Scratchpad (`activeFilter === 'scratchpad'`).
  - [x] Uninitialized setup pane with primary creation and note picker triggers.
  - [x] Command Palette quick action to jump to Scratchpad.
  - [x] Header badge in `EditorPane` highlighting scratchpad note status.
- [x] Hardening & Remediation (`/keen-review`):
  - [x] Fixed `listNotes` in `apps/desktop/src/lib/queries/notes.ts` to respect `filter.includeArchived`.
  - [x] Scoped desktop `NotesListPane` to `[target]` under `activeFilter === 'scratchpad'` in `use-notes-store.ts`.
  - [x] Debounced mobile content updates (500ms) with explicit `flushContent()` on unmount/actions in `scratchpad-editor.tsx`.
  - [x] Eliminated live-query state-mirror feedback loops by rehydrating only on `note.id` transitions.
- [x] Task Backlog Cleanup (`TODO.md`): Removed resolved scratchpad task from active items.

---

## 🛡️ User Privacy & Account Deletion Compliance — 2026-11-15
* **Status**: Completed
* **Scope**: In-app user account deletion surface integration satisfying Apple App Store & Google Play privacy compliance requirements.

- [x] Account Deletion Surface (`profile/index.tsx`): Configured `ACCOUNT_DELETION_URL` (`https://ikeen.leslychuo.me/delete-account`) with interactive `Pressable` button and `openBrowserAsync` WebBrowser presentation.
- [x] Task Cleanup (`TODO.md`): Removed completed account deletion requirement from active backlog.

---

## 🖥️ Desktop Parity: Note Blocks, Reminders Engine, Scrolling Fix & Ably Realtime — 2026-11-10
* **Status**: Completed
* **Scope**: Universal scrolling repair across NoteList, Editor, Delivery Ledger, and Modals (`scroll-area.tsx`), Note Blocks integration with strict single media block invariant (`block-codec.ts`, `note-blocks.ts`, `EditorPane.tsx`), desktop Reminders engine with SQLite persistence, native notification scheduling (`reminders.ts`, `ReminderDialog.tsx`), focus sync cooldown throttle (`MIN_FOCUS_SYNC_INTERVAL_MS = 30_000`), and Ably Realtime WebSocket delta synchronization on `'sync:invalidate'` events.

- [x] Universal Scrolling Fix (`scroll-area.tsx`): Configured `overflow-y-auto overscroll-contain` on Viewport and `min-h-0 overflow-hidden` on Root
- [x] Focus Sync Throttle (`sync-manager.ts`): Enforced 30-second cooldown on window focus to eliminate redundant DB queries and network calls
- [x] Desktop Reminders Engine (`schema.ts`, `migrations.ts`, `reminders.ts`):
  - [x] SQLite `reminders` table and relations matching mobile schema
  - [x] CRUD operations with `sync_outbox` bi-directional mutation queueing
  - [x] Local desktop notification dispatch via `@tauri-apps/plugin-notification`
- [x] Reminders UI Surfaces (`ReminderDialog.tsx`, `EditorPane.tsx`, `NoteCardItem.tsx`, `AppSidebar.tsx`):
  - [x] Modal with quick presets (Later Today 6 PM, Tomorrow 9 AM, Next Week), custom date/time, and repeat intervals
  - [x] Interactive bell action button in `EditorPane` header displaying current due date
  - [x] Contextual reminder timestamp chip on `NoteCardItem`
  - [x] Reminders navigation item in `AppSidebar` with live uncompleted reminders count badge
  - [x] Pure Drizzle ORM query filtering (`filter.remindersOnly`) using `inArray(notes.id, activeNoteIds)` with zero raw SQL
- [x] Modular Note Blocks Integration (`block-codec.ts`, `note-blocks.ts`, `EditorPane.tsx`):
  - [x] Serialization & deserialization codec for Text, Checklist, and Media blocks
  - [x] Strict Single Media Block Invariant: Enforced at most one media block per note on desktop; excess blocks merged into primary block
  - [x] Zero Content Loss: Safe `getBaseBlocks()` transition converting existing note text into Block 0 before appending new blocks
  - [x] Editor Header Menu: `+ Block` dropdown with Text Block, Checklist Block, and Media Block options
  - [x] Inserter Actions: Explicit `+ Add Text Block` in both structured and markdown views
  - [x] Interactive Checklist Editor: Inline `<input>` item editing, Enter-to-focus newly created tasks automatically without mouse clicks, hover delete button, and checked toggle
  - [x] Clean Media Upload Pipeline (Zero Base64): Local sandboxed storage (`file-system.ts`), background queueing via `media_sync_outbox`, multipart upload to `POST /media/upload`, reactive `useMediaUploadStore`, cloud URL reconciliation, and outbox sanitization
  - [x] Full Preview Mode Blocks: Seamless rendering of main note markdown along with all modular blocks (checklists, text blocks, and media image grid) in the Preview tab
  - [x] Delta sync ingestion in `sync-manager.ts` (`upsertBlockFromSync`, `upsertReminderFromSync`)
- [x] Ably Realtime Integration (`sync-manager.ts`, `sync-api.ts`):
  - [x] Client connection to `user:${userId}` channel via `/sync/realtime-auth` token requests
  - [x] Automatic delta pull on `'sync:invalidate'` events
  - [x] Automatic channel cleanup on user logout
- [x] Version Invariant: Maintained `v0.1.0` dynamically retrieved from `@tauri-apps/api/app` in `SettingsDialog.tsx`

---

## 🔔 Server Push Notifications, Multi-Token Engine & Agent Creation Triggers — 2026-11-10
* **Status**: Completed
* **Scope**: Server-to-device push notification pipeline utilizing the official Expo Server SDK (`expo-server-sdk` v8.0.0), multi-token per device and multi-device per user tracking (`PushToken`), database persistence (`Notification`), creation-only triggers for Agent and MCP (`createNote`, `createFolder`, `setReminder`), test push API endpoint (`POST /notifications/test`), and mobile push token lifecycle registration (`push-token.service.ts`).

- [x] Push Token & Notification Schema Delegates (`apps/api/src/prisma/prisma.service.ts`): Wired `pushToken` and `notification` delegates
- [x] Push Token DTOs (`apps/api/src/modules/notifications/dto/`): `RegisterPushTokenDto`, `DeregisterPushTokenDto`, and `SendTestNotificationDto`
- [x] Dedicated Push Notification Service (`apps/api/src/modules/notifications/push-notification.service.ts`):
  - [x] `sendPushNotification(props)`: Dedicated method with proper props, database persistence, and Expo push dispatch
  - [x] `registerPushToken(userId, dto)`: Upsert by unique token supporting multi-token per device and multi-device per user
  - [x] `deregisterPushToken(userId, token)`: Prunes tokens on logout
  - [x] Dead token cleanup: Automatic removal from `prisma.pushToken` on `DeviceNotRegistered` ticket error
  - [x] `sendAgentEntityCreatedPush(userId, options)`: Dedicated entity creation dispatch
- [x] Creation-Only Hooks:
  - [x] `NotesToolService` (`notes-tool.service.ts`): Dispatches push notification strictly on note creation
  - [x] `FoldersToolService` (`folders-tool.service.ts`): Dispatches push notification strictly on new folder creation (`!alreadyExisted`)
  - [x] `RemindersToolService` (`reminders-tool.service.ts`): Dispatches push notification strictly on new reminder creation (`!existing`)
- [x] Notifications API Endpoints (`apps/api/src/modules/notifications/notifications.controller.ts`):
  - [x] `POST /notifications/push-token`: Register/refresh device push token
  - [x] `DELETE /notifications/push-token`: Deregister device push token
  - [x] `POST /notifications/test`: Send test push notification using userId
- [x] Mobile Client Push Registration (`apps/mobile/src/lib/services/push-token.service.ts`):
  - [x] Permission check and Expo push token retrieval via `expo-notifications`, `expo-device`, `expo-constants`
  - [x] Hardware metadata payload and local cache to avoid duplicate network calls
  - [x] Auto-registration on user authentication in `_layout.tsx`
  - [x] Token deregistration on user logout in `auth-store.ts`
  - [x] Tapping notification routes user directly to `/notes/[id]`
- [x] Unit Test Suite (`apps/api/test/notifications/push-notification.service.spec.ts`): Token registration, push delivery, DB persistence, and dead token cleanup
- [x] Multi-Reminder NoteCard Loop & Right-Aligned Inline Check Buttons (`note-card.tsx`):
  - [x] Looping over all non-deleted reminders for a note with uncompleted-first sorting
  - [x] Pressing any reminder chip opens `ReminderSheet` in edit mode targeting that specific reminder
  - [x] Right-aligned small circular inline button (`Pressable`, `hitSlop={8}`) to mark as complete/incomplete with haptic feedback
  - [x] Event propagation stop (`e.stopPropagation()`) ensuring taps do not trigger card navigation or open sheet
  - [x] `ReminderSheet` state synchronization on presentation (`useEffect` on `isPresented`, `initialDueAt`, `initialRepeat`)
  - [x] Universal rendering across both `grid` and `list` card layouts with full memoization (`areRemindersEqual`)

---

## ⏰ Note Reminders, Local Notification Engine & Discrete Schema — 2026-11-08
* **Status**: Completed
* **Scope**: Discrete `reminders` schema across mobile (Drizzle SQLite) and API (Prisma PostgreSQL), shared types in `@repo/types`, background & scheduled notifications via `expo-notifications`, native deep-linking to `/notes/[id]`, profile notification permission toggle, bulk action bar `Bell` trigger, interactive card chips, and offline outbox synchronization.

- [x] Shared Types (`@repo/types`): `Reminder`, `CreateReminderInput`, `UpdateReminderInput`, `ReminderRepeat`, `SyncEntityType`
- [x] Mobile Drizzle Schema (`schema.ts`, `0008_unknown_mastermind.sql`): `reminders` table, cascade foreign keys, indices, and `sync_outbox` enum
- [x] Backend Prisma Schema (`schema.prisma`): `model Reminder`, `ReminderRepeat` enum, `SyncEntity.reminders`
- [x] Notification Engine (`reminder-service.ts`): Channels, permissions, local OS scheduling, cancellation, deep-linking listener
- [x] Reminder Queries & Mutations (`reminders.ts`): `useLiveRemindersForNote`, `useLiveUpcomingReminders`, `createReminder`, `batchCreateReminders`, `toggleReminderCompleted`, `deleteReminder`, outbox enqueue
- [x] Profile Permission Action (`profile/index.tsx`): Added Reminders & Alerts permission row with 1-tap request / settings trigger
- [x] UI Components (`reminder-sheet.tsx`): Quick presets (Later today, Tomorrow 9 AM, Next week, Custom), repeat options, save & clear
- [x] Bulk Actions Integration (`notes-bulk-action-bar.tsx`, `notes-grid-container.tsx`): `Bell` button and batch scheduling
- [x] Note Card Integration (`note-card.tsx`): Live reminder hook, action bar bell indicator, and interactive completion chip
- [x] Note Editor Integration (`note-editor.tsx`, `notes-options-dropdown.tsx`): Contextual "Remind Me" action and sheet mounting
- [x] Bi-Directional Sync Pipeline (`sync.service.ts`, `sync-manager.ts`): LWW mutation processing and delta pull

---

## 🤖 Agent Autonomy, Response Brevity & NestJS 12 Route Migration — 2026-11-08
* **Status**: Completed
* **Scope**: Google Gemini-style prompt architecture (zero preamble, zero echoing, autonomous execution, outcome-only confirmations), in-memory active agent session preservation (useAgentSession), agent sidebar drawer with infinite conversation query, and NestJS 12 path-to-regexp v8 wildcard route migration ({*path}).

- [x] Agent Prompt Overhaul (ikeen.prompt.ts, segments.ts): Gemini outcome pattern, anti-filler constraints
- [x] Prompt Test Suite (ikeen.prompt.spec.ts): 9/9 unit tests asserting brevity, zero echoing, and outcome patterns
- [x] In-Memory Session Hook (use-agent-session.ts): Continuous mounting & draft preservation
- [x] Agent Sidebar Drawer (_layout.tsx, agent-drawer-content.tsx): Infinite conversation pagination
- [x] NestJS 12 Route Migration (main.ts): Replaced deprecated (.*) wildcards with {*path}
- [x] Task Triage (TODO.md): Resolved warning logs and completed sidebar item

---

## 🖥️ Desktop Polish: Sidebar Cleanup, Folder Manager & Packaging Dry Run — 2026-11-08
* **Status**: Completed
* **Scope**: Remove deprecated AI Memories and MCP sidebar buttons, promote Pinned Notes and Archived Notes smart filters with live badges, implement complete folder management (create modal, edit name/color with 8 curated swatches, safe delete with unfiling, sidebar hover actions, note folder assignment dropdown), generate Ed25519 in-app updater keys, and perform end-to-end Windows x64 release packaging dry-run producing signed NSIS (.exe) and WiX (.msi) bundles.

- [x] Deprecate & remove AI Memories and MCP Tools from sidebar and command palette
- [x] Promote Pinned Notes and Archived Notes smart filter navigation items with real-time counts
- [x] Build `FolderEditDialog` modal supporting Create/Edit, 8 curated colors, live preview, and safe deletion
- [x] Add inline folder create trigger (`+`) and hover action menu (`...` -> Edit / Delete) in sidebar
- [x] Add note folder assignment dropdown pill in `EditorPane` header
- [x] Wire folder CRUD mutations into `use-notes-store` with Drizzle SQLite persistence and sync outbox queue
- [x] Add `⌘⇧F` keyboard shortcut in `CommandPalette` to open folder creation modal
- [x] Generate Ed25519 updater keypair (`ikeen.key` & `ikeen.key.pub`) and configure `pubkey` in `tauri.conf.json`
- [x] Add root packaging convenience script `"package:desktop"` in `package.json`
- [x] Reclaim disk space on drive `C:` by clearing debug caches
- [x] Execute release packaging dry-run generating verified installers and minisign signatures:
  - [x] `iKeen_0.1.0_x64-setup.exe` (3.97 MB) + `.sig`
  - [x] `iKeen_0.1.0_x64_en-US.msi` (5.38 MB) + `.sig`
- [x] Document GitHub Actions secret configuration (`TAURI_SIGNING_PRIVATE_KEY`) in `walkthrough.md`

---

## 🖥️ Desktop Phase 4: Production Release Pipeline & In-App Updater — 2026-11-08
* **Status**: Completed
* **Scope**: Automated in-app updater pipeline (`@tauri-apps/plugin-updater`, `tauri-plugin-updater` v2, Ed25519 signatures, `latest.json` release manifest), settings updates card (`apps/desktop/src/components/modals/SettingsDialog.tsx`), multi-platform GitHub Actions workflows (`.github/workflows/desktop-ci.yml` & `.github/workflows/desktop-release.yml`), and centralized remote MCP strategy documented in `docs/architecture/MCP_ARCHITECTURE.md`.

- [x] Automated In-App Updater Plugin Integration (`Cargo.toml`, `lib.rs`, `tauri.conf.json`, `capabilities/default.json`)
- [x] In-App Updater React Hook (`apps/desktop/src/lib/updater/use-updater.ts`)
- [x] Software Updates Settings Card (`apps/desktop/src/components/modals/SettingsDialog.tsx`)
- [x] GitHub Actions Continuous Integration Workflow (`.github/workflows/desktop-ci.yml`)
- [x] GitHub Actions Multi-Platform Release Matrix Workflow (`.github/workflows/desktop-release.yml`)
- [x] Centralized Remote MCP Architecture & Strategy Documentation (`docs/architecture/MCP_ARCHITECTURE.md`)
- [x] Verification (TypeScript check passed with 0 errors)

---

## 🖥️ Desktop Phase 3: Desktop UX, Multi-Window & Native Ergonomics — 2026-11-08
* **Status**: Completed
* **Scope**: Spotlight Quick-Capture HUD (`⌘⇧Space`), background system tray persistence with dynamic sync status, full-featured `⌘K` command palette across notes, folders, tags, and actions, note list arrow (`↑`/`↓`) and vim (`j`/`k`) navigation, editor keyboard ergonomics (`Tab` indentation, `⌘B`/`⌘I` markdown formatting, `⌘S` flush), and keyboard shortcuts cheatsheet (`?`/`⌘/`).

- [x] Three-Pane Layout & Sidebar Integration
- [x] Global Quick-Capture Window (`⌘⇧Space`) & Autostart
- [x] System Tray Applet & Dynamic Sync Tooltip (`update_tray_status`)
- [x] Full-Featured Command Palette (`⌘K`)
- [x] Note List Keyboard Navigation & Auto-Scroll
- [x] Editor Formatting & Indentation Ergonomics
- [x] Shortcuts Cheatsheet Modal (`?` / `⌘/`)
- [x] Verification (TypeScript check, Tauri IPC, Drizzle ORM)

---

## 🖥️ Desktop Phase 2: Local Storage Engine & Sync Architecture — 2026-10-31
* **Status**: Completed
* **Scope**: Embedded SQLite engine on desktop via @tauri-apps/plugin-sql and Drizzle ORM (drizzle-orm/sqlite-proxy), FTS5 virtual tables with synchronization triggers, outbox mutation queue with coalescing, bi-directional push/pull sync engine with Last-Write-Wins (LWW) conflict resolution, startup onboarding seeder, and reactive Zustand store integration.

- [x] Schema & Embedded SQLite Setup
- [x] Local Query & Repository Layer
- [x] Outbox & Bi-Directional Synchronization
- [x] UI State Integration
- [x] Verification

---

## 📱 Custom Option Sheet Refactor — 2026-10-18
* **Status**: Completed
* **Scope**: Centralize manual bottom sheets and standardize component wrappers across the mobile app.

- [x] Create core `OptionSheet` component (`apps/mobile/src/components/ui/option-sheet.tsx`)
- [x] Refactor `OpenURLSheet` to use `OptionSheet`
- [x] Refactor `NotesEditorToolbarBlocks` to use `OptionSheet`
- [x] Refactor `NotesOptionsDropdown` (Sheet variant) to use `OptionSheet`
- [x] Refactor `MoveToFolderSheet` to use `OptionSheet`
- [x] Run Monorepo Typecheck & Lint verification (`bun run check-types`, `bun run lint`)

---

## 📝 Block-Based Note Editor Experience — 2026-10-18
* **Status**: Completed
* **Scope**: Discrete block entities (`note_blocks`), reactive live queries, outbox synchronization, modular UI components (`TextBlock`, `ListBlock`, `MediaBlock`), drag handles, and mutual exclusivity with deterministic prepend conversion.

- [x] Phase 1: Shared TypeScript interfaces in `@repo/types` (`BlockType`, `ListType`, `ListItem`, `MediaItem`, `NoteBlock`, etc.)
- [x] Phase 1: Drizzle SQLite table `note_blocks` with cascade foreign keys, indices, and updated `sync_outbox` entity enum
- [x] Phase 1: Backend Prisma schema updated with `NoteBlock` model and relations
- [x] Phase 2: Dedicated query module `apps/mobile/src/lib/queries/note-blocks.ts` with `useLiveNoteBlocks`, CRUD operations, atomic `reorderBlocks`, and idempotent `convertNoteContentToBlock`
- [x] Phase 3: Core block UI components:
  - [x] `BlockWrapper` (`block-wrapper.tsx`): GripVertical drag handle, type badge, and block options sheet (move up/down, duplicate, delete)
  - [x] `TextBlock` (`text-block.tsx`): Markdown text input (edit) and `MarkdownBody` (view)
  - [x] `ListBlock` (`list-block.tsx`): Interactive checkboxes, bullets, numbers, enter/backspace item operations, and optional header/footer
  - [x] `MediaBlock` (`media-block.tsx`): `expo-image` rendering, local/sync badge indicators, and fullscreen lightbox preview
- [x] Phase 4: Container & Coordination:
  - [x] `BlockContainer` (`block-container.tsx`): Reactive state via `useLiveNoteBlocks`, automatic conversion of legacy content, reordering handlers
- [x] Phase 5: Editor Wiring:
  - [x] Update `NoteEditor` to mount `BlockContainer`
  - [x] Guarantee note persistence before block instantiation (foreign key integrity)
  - [x] Wire `NoteBottomToolBar` block action sheet to add text, checklist, and media blocks
  - [x] Update `NoteCard` snippet fallback for block-based notes (`note.summary` or "Structured note")
- [x] Phase 6: Sync Pipeline & Schema Alignment — `2026-10-18`:
  - [x] Full-stack `note_blocks` sync pipeline (push mutations & pull deltas)
  - [x] Backend Prisma schema: `NoteBlock` model, `BlockType` enum, and `note_blocks` in `SyncEntity`
  - [x] API DTOs & Service: `BlockChangesDto`, `BlockMutationDto`, and LWW conflict resolution (`upsertBlockWithLww`)
  - [x] Shared Types: Extended `SyncPullResponse` with `note_blocks?: NoteBlock[]`
  - [x] Mobile Sync Manager: Integrated `upsertBlockFromSync` into `pull()` handler
  - [x] Strict Schema Alignment: Purged non-schema `items` property in favor of unified `content`
  - [x] Update checklists and architectural docs

---

## 🛡️ Audit Logging System — 2026-10-18
* **Status**: Completed
* **Scope**: API audit logging, gated mobile/web screens, and admin filtering.

- [x] Backend: Update `JwtStrategy` to include `type` in user selection
- [x] Backend: Create `AdminGuard` for administrative route protection
- [x] Backend: Implement `AuditController` and register in `AuditModule`
- [x] Backend: Implement `AuditService.getLogs` with filtering
- [x] Mobile: Create `AuditScreen` (`apps/mobile/src/app/(tabs)/profile/audit.tsx`)
- [x] Mobile: Update `ProfileScreen` to gate audit log link by `admin` role
- [x] Web: Create `AuditPage` (`apps/web/app/dashboard/audit/page.tsx`)
- [x] Web: Update `dashboard-sidebar.tsx` to gate audit log link by `admin` role
- [x] Run Monorepo Typecheck & Lint verification

---

## 🔄 Note Block Sync Optimization, Integrity & Wrapper Action Injection (Phase 1) — 2026-10-22
* **Status**: Completed
* **Scope**: Zero per-keystroke SQLite/outbox writes (commit on blur & done via `useStagedBlockUpdates`), full parent note & block sync pipeline integrity (parent existence in `createBlock`, server-side block delete, list metadata codecs, strict outbox status failure classification), contextual block action injection into `BlockWrapper` via `useRegisterBlockActions`, and modular editor refactor.

- [x] Commit-on-Blur & Commit-on-Done State Management:
  - [x] Extract `useStagedBlockUpdates` hook (`apps/mobile/src/components/notes/blocks/use-staged-block-updates.ts`) with synchronous `dirtyBlocksRef` and in-memory `dirtyOverlay`
  - [x] Stage typing updates in memory across `TextBlock`, `ListBlock`, and `MediaBlock` captions without per-keystroke SQLite or outbox writes
  - [x] Commit individual block edits on input `onBlur` (`commitBlock`)
  - [x] Immediately persist discrete structural updates (`handleImmediateUpdate`) merging any active staged edits
  - [x] Expose `flushBlocks()` via `BlockContainerHandle` (`BlockContainer`) and await it in `NoteEditor.saveNote()` before switching to view mode, on navigation back (`beforeRemove`), and on app backgrounding (`AppState`)
- [x] Block Sync Pipeline Integrity:
  - [x] Enforce parent note existence directly inside `createBlock(noteId, input)` in `apps/mobile/src/lib/queries/note-blocks.ts`
  - [x] Handle `b.action === 'delete'` in backend `upsertBlockWithLww` (`apps/api/src/modules/notes/notes.service.ts`) with note ownership validation
  - [x] Implement app-local server block content codec (`packServerBlockContent`, `unpackServerNoteBlock`) in `apps/api/src/modules/notes/block-content.codec.ts` with explicit `null` removal semantics
  - [x] Implement mobile block content codec (`unpackNoteBlock`, `serializeBlockContent`, `toBlockOutboxPayload`, `formatNoteWithBlocks`) in `apps/mobile/src/lib/queries/block-content.codec.ts`
  - [x] Add list validation on `BlockChangesDto` in `apps/api/src/modules/sync/dto/sync-push.dto.ts`
  - [x] Two-phase SQLite position re-indexing and outbox enqueueing in `deleteBlock` and `reorderBlocks` to eliminate mid-loop sync race conditions
  - [x] Implement `classifySyncPushFailure(status)` in `outbox.ts`: reset transient / offline (status 0, 401, 403, 408, 429) to `pending` without penalty; increment retry count on 5xx and client rejections
  - [x] Restored `lt(syncOutbox.retryCount, SYNC_CONSTANTS.MAX_RETRIES)` in `getPendingOutbox` to halt poison pills
- [x] Contextual Block Actions in `BlockWrapper`:
  - [x] Create `BlockWrapperContext` and idempotent `useRegisterBlockActions` hook with structural signature check (`block-wrapper.tsx`)
  - [x] Register list-type switching and header/footer actions from `ListBlock` into `BlockWrapper`'s `OptionSheet`
  - [x] Display dynamic block type badge (`LIST • CHECKBOX`, `LIST • BULLET`, `LIST • ORDERED`) when editing
- [x] Clean Architecture & Monorepo Refactor:
  - [x] Centralize `createDefault*BlockInput` and `cloneBlockInput` in `block-factories.ts`
  - [x] Unify block creation boilerplate in `NoteEditor` (`handleAddBlock`)
  - [x] Unify block position shifting in `BlockContainer` (`handleMoveBlock`)
  - [x] Reusable agent skill created in `.agents/skills/ikeen-mobile-patterns/SKILL.md`
  - [x] Verified full monorepo typechecks pass cleanly (`bun run check-types`)

---

## ✅ Interactive List Block Experience (Phase 2) — 2026-10-22
* **Status**: Completed
* **Scope**: Enter-key item creation, Backspace deletion on empty items, multi-line paste parsing & splitting, collapsible Checked Items section with Reanimated transitions, and intra-list item drag-and-drop reordering.

- [x] Enter Key Newline Creation, Backspace Deletion & Multi-Line Paste Splitting:
  - [x] Extend `MarkdownEditor` (`apps/mobile/src/components/markdown/markdown.tsx`) with `singleLine` and `onKeyPress` support while preserving `\n` detection before resetting `internalValue`
  - [x] Implement pure list manipulation helpers (`parsePastedListLine`, `applyItemTextOrSplit`, `removeEmptyItemOnBackspace`, `reorderListGroup`) in `apps/mobile/src/components/notes/blocks/list-block.utils.ts`
  - [x] Support `Enter` newline splitting and multi-line paste into discrete `ListItem`s with automatic prefix stripping (`- [ ]`, `- [x]`, `* `, `• `, `1. `) and focus propagation
  - [x] Support `Backspace` on empty items to remove the item and focus the previous item within the same group
- [x] Checked Items Section & Slide Animation:
  - [x] Partition `checkbox` list items into `activeItems` and `checkedItems` while keeping `bullet` and `number` list items in a single list
  - [x] Add collapsible `Checked (N)` section in `ListBlock` (`apps/mobile/src/components/notes/blocks/list-block.tsx`) with animated chevron and Reanimated `LinearTransition`, `FadeInDown`, and `FadeOutUp`
- [x] Intra-List Item Reordering:
  - [x] Extract memoized `ListItemRow` (`apps/mobile/src/components/notes/blocks/list-item-row.tsx`) with `GripVertical` drag handle and `Gesture.Pan()` via `scheduleOnRN` (`react-native-worklets`)
  - [x] Persist structural item mutations (`Enter` split, multi-line paste, `Backspace` delete, checkbox toggle, and drag reorder) via `onImmediateUpdate`, while keeping regular typing on `onStageUpdate` + `onBlur` (`onCommit`)
- [x] Verified full monorepo typechecks pass cleanly (`bun run check-types`)

---

## 📦 Media Pickers, FileSystem & Audio Streaming (Phase 2.0-beta) — 2026-10-23
* **Status**: Completed
* **Scope**: Native device integration for picking, saving, streaming, and manipulating all supported media block types (`image`, `audio`, `file`).

- [x] Native Pickers & Permissions:
  - [x] Implement `ImagePicker` integration (`apps/mobile/src/lib/media/pickers.ts`) for camera capture and gallery multi-selection
  - [x] Implement `FilePicker` / document picker integration (`expo-document-picker`) for general attachments with metadata extraction (`mimeType`, `size`, `name`)
  - [x] Implement permissions management with OS settings prompt (`apps/mobile/src/lib/media/permissions.ts`)
- [x] Local FileSystem Storage & Sandboxing:
  - [x] Copy picked media to app-sandboxed permanent storage (`FileSystem.documentDirectory + "media/"`) to prevent cache purging and invalid local URIs (`apps/mobile/src/lib/media/file-system.ts`)
  - [x] Implement safe asset deletion on item/block removal and human-readable `formatFileSize`
- [x] Audio Streaming & Media Player Engine:
  - [x] Integrate hardware-accelerated audio streaming/playback handler (`expo-audio`) with `useAudioPlayerState` (`apps/mobile/src/lib/media/use-audio-player.ts`)
  - [x] Implement playback state machine (loading, playing, paused, scrubbing, duration tracking, auto-pause on unmount)
  - [x] Implement `AudioRecordingSheet` with real-time second counter, cancel/save controls, and sandboxed audio persistence
- [x] Block Integration & Purposeful UI/UX:
  - [x] Refactor `MediaBlock` (`apps/mobile/src/components/notes/blocks/media-block.tsx`) to partition visual images, audio cards (`MediaAudioCard`), and document attachments (`MediaFileCard`)
  - [x] Wire contextual block actions (`BlockWrapper`) and bottom toolbar actions for Take Photo, Add Photos, Attach File, and Record Audio
  - [x] Configure production iOS `infoPlist` usage descriptions and Android permissions in `app.json`
- [x] Verified full monorepo typechecks pass cleanly (`bun run check-types`)

---

---

## 🎨 Unified Media Experience & Layout Overhaul (Phase 3) — 2026-10-24
* **Status**: Completed
* **Scope**: Unified single-scroll horizontal media carousel across all media types, swipeable full-screen preview modal with left/right paging, "See All" 2-column grid modal, animated color-changing sync border, circular 3-dot menu button, 2-line bottom metadata scrim, and expandable single-line caption sheet.

- [x] Unified Media Block Carousel:
  - [x] Consolidate images, audio recordings, and files into a single horizontal scroll carousel with uniform `aspect-[4/5]`, `w-44 h-56`, `rounded-3xl` cards
  - [x] Implement section header with dynamic attachment count (`Attachments (N)`) and `See all` action button
- [x] Unified Media Card (`media-card.tsx`):
  - [x] Full-bleed image preview with gradient scrim for photos
  - [x] Centered SVG rhythmic soundwave and play pill for audio recordings
  - [x] Colored file-type glyph cards (PDF crimson, Sheet emerald, Code cyan, Archive amber) for documents
  - [x] Top-right circular translucent `⋮` (`MoreVertical`) menu button
  - [x] Bottom dark gradient scrim with 2 lines: bold truncated filename and category/source subtitle (`Camera`, `Audio • 02:45`, `PDF • 3.4 MB`)
- [x] Animated Sync Border (`animated-sync-border.tsx`):
  - [x] Reactive `react-native-reanimated` color-cycling border during active upload (`cyan` -> `indigo` -> `emerald`)
  - [x] Crimson border for failed uploads, amber for pending, and settled subtle border for cloud-synced items
- [x] Swipeable Full-Screen Preview Modal (`media-preview-modal.tsx`):
  - [x] Horizontal paging `FlatList` (`pagingEnabled`) supporting left/right swipe navigation across all media items
  - [x] Fullscreen contain view for images
  - [x] Immersive audio player with interactive SVG waveform scrubber (`audio-waveform.tsx`), circular play/pause, and tabular time readout
  - [x] Document preview card with native file sharing/opening CTA
  - [x] Bottom expandable caption: truncated to 1 line by default, smoothly expands on tap to show full markdown details with inline editing
- [x] "See All" 2-Column Grid Modal (`media-grid-modal.tsx`):
  - [x] Full-page modal with 2-column grid (`numColumns={2}`) rendering unified media cards
  - [x] Direct transition to full-screen preview modal upon card selection
- [x] Contextual Action Menu (`media-options-dropdown.tsx` & `media-file-info-sheet.tsx`):
  - [x] Consolidated options menu into unified `MediaOptionsDropdown` supporting `variant="sheet" | "dropdown"` (matching `NotesOptionsDropdown`)
  - [x] Native `@expo/ui/jetpack-compose` anchored dropdown menu support
  - [x] Lifted `infoItem` state to parent (`MediaPreviewModal`), removing File Info from card menu and making it exclusively accessible via preview modal
  - [x] Integrated `OptionSheet` for `Edit Caption`, `File Info`, `Share / Open File`, `Retry Upload`, and `Delete Attachment`
  - [x] Safely eliminated redundant `media-menu-sheet.tsx` component


---

## 🎨 Mobile Media Polish & Architectural Refinements — 2026-10-25
* **Status**: Completed
* **Scope**: Distraction-free preview modal with chrome toggling, image pinch-to-zoom, polished inline caption editing, caption in file info modal with direct edit trigger, native linear gradient for card labels, stackable media blocks, prepend new media items to index 0, glowing sprint border animation, and permanent original filename preservation with timestamps.

- [x] Distraction-Free Media Preview:
  - [x] Tap on preview body toggles visibility of header and bottom caption bar simultaneously (`isChromeVisible`).
  - [x] Implemented multi-touch pinch-to-zoom (up to 4x) and pan on preview images via `<ScrollView maximumZoomScale={4}>`.
- [x] Polished Caption Editing Flow:
  - [x] Removed test/debug styling (`bg-green-500/50`).
  - [x] Collapsed state: clean translucent card displaying caption up to 3 lines or subtle "Add a caption..." pill.
  - [x] Expanded state: inline multiline `TextInput` with auto-focus, checkmark save button, and auto-save on blur / submit.
  - [x] Integrated caption editing into `MediaFileInfoSheet` with dedicated `MessageSquare` metadata row and `Edit3` button that dismisses sheet and launches inline caption editor.
- [x] Visual Styling & Animations:
  - [x] Native `LinearGradient` from `expo-linear-gradient` for media card labels (`["transparent", "rgba(0, 0, 0, 0.45)", "rgba(0, 0, 0, 0.88)"]`) blending seamlessly into photos.
  - [x] Glowing sprint border animation (`animated-sync-border.tsx`): 1000ms loop with accelerated color cycle and pulsing outer shadow glow (`shadowColor`, `shadowRadius: 10`, `shadowOpacity: 0.85`, `elevation: 6`).
- [x] Media Item Ordering & Block Stacking:
  - [x] Media item insertion order: prepends new media items to `index: 0` (`[...newItems, ...itemsRef.current]`) inside `media-block.tsx` so newest additions appear first in carousels and grids.
  - [x] Stackable media blocks: adding media from the bottom accessory bar always creates a new discrete media block (`createBlock(note.id, createDefaultMediaBlockInput(newItems))`) following natural block flow, while block contextual actions append to that specific block.
- [x] Filename Preservation & Cloud Caching:
  - [x] Permanent preservation of original filenames when importing local assets via `${sanitizedBase}_${Date.now()}.${ext}` in `saveAssetToSandbox` while keeping human-readable `name`.
  - [x] Preserved `original_filename` from Mediadock responses during cloud upload reconciliation and cloud download caching (`${baseName}_${Date.now()}.${ext}`).
- [x] Verification:
  - [x] Verified zero TypeScript compilation errors (`tsc -p apps/mobile/tsconfig.json --noEmit`).

* **Status**: Completed
* **Scope**: Background media asset uploads directly to `mediadock.leslychuo.me`, dedicated `media_sync_outbox` table, reactive Zustand progress store, startup resume scanning, queue drain loop, and outbox reconciliation.

- [x] Schema & Outbox Alignment:
  - [x] Dropped redundant `synced` property from `MediaItem` in `@repo/types`, API codecs, and mobile codecs (presence of `url` indicates cloud availability)
  - [x] Added `media_sync_outbox` table in mobile Drizzle schema with status enum (`pending`, `uploading`, `failed`), retry counters, indices, and generated migration `0006_safe_nova.sql`
- [x] Direct Mobile Upload & Queue Worker:
  - [x] Created `useMediaUploadStore` Zustand store for reactive in-flight upload progress tracking (`0–100%`) without thrashing SQLite
  - [x] Implemented `upload-service.ts` with `FileSystem.createUploadTask` targeting `https://mediadock.leslychuo.me/api/v1/upload` with `folder: "notes-media"` parameter
  - [x] Implemented queue worker drain loop (`while (true)`) with bounded concurrency (2 uploads in parallel)
  - [x] Automatic block reconciliation on upload completion: patches `note_blocks.content` with the remote URL and enqueues note block sync into `sync_outbox`
  - [x] Wired `enqueueMediaUpload` into media ingestion (`handleAppendMediaItems` in `NoteEditor` and `appendMediaItems` in `MediaBlock`)
  - [x] Connected cancellation and cleanup of pending/failed media jobs on block/item deletion
- [x] Startup & Cross-Device Sync Caching:
  - [x] Implemented indexed `reconcileUnsyncedMedia()` wired into `syncManager.init()` on app launch and network changes
  - [x] Hardened `upsertBlockFromSync` to preserve local sandbox `localUri` across cross-device pulls and trigger background `cacheRemoteMediaLocally` for incoming cloud media
- [x] UI/UX & Performance:
  - [x] Isolated caption keystroke updates to preserve `React.memo` boundaries ($O(1)$ render isolation)
  - [x] Wired `useMediaUploadProgress` into `VisualImageCard`, `MediaAudioCard`, and `MediaFileCard` with progress %, error state, and retry action
- [x] Verification:
  - [x] Verified targeted mobile typecheck passes cleanly (`bun run --cwd apps/mobile check-types` -> 0 errors)

---

## 🃏 Phase 4: NoteCard Structured Block & Media Previews — 2026-10-26
* **Status**: Completed
* **Scope**: Prominent media cover previews on NoteCards, structured content previews (first 3 list items with checkboxes/bullets/numbers + "+N more", markdown-stripped text snippets), and optimized Drizzle relational queries with `withBlocks` filtering.

- [x] Schema & Relational Query Infrastructure:
  - [x] Added `withBlocks?: boolean` to `ListNotesOptions` in `@repo/types`.
  - [x] Defined Drizzle `notesRelations` and `noteBlocksRelations` in `apps/mobile/src/db/schema.ts` to link notes to their ordered blocks.
  - [x] Implemented `buildNotesRelationalQuery` with `with: { blocks: true }` in `apps/mobile/src/lib/queries/notes.ts`.
  - [x] Updated `useLiveNotes` and `listNotes` to fetch and unpack structured blocks by default (`withBlocks !== false`).
  - [x] Optimized metric-only query in `ProfileScreen` with `withBlocks: false` to eliminate join overhead.
- [x] Structured Preview Components (`note-card-preview.tsx`):
  - [x] `MediaCoverPreview`: Prominent thumbnail cover using `expo-image` (`contentFit="cover"`) for photos, and audio/file banners for voice recordings and documents, with `+N` badge for multi-item media.
  - [x] `ListBlockPreview`: First 3 items with exact list-type markers (square checkboxes with checked status, bullet dots, or ordered numbers) and a `+N more` counter.
  - [x] `stripMarkdown`: Fast regex-based markdown token stripper for clean plain text display.
- [x] NoteCard Integration (`note-card.tsx`):
  - [x] Flush media cover thumbnail mounted at the top of the card container.
  - [x] First block content preview: renders `ListBlockPreview` for list blocks, stripped text for text blocks, and falls back to `note.summary` / `note.content`.
  - [x] Updated memo equality `areNoteCardPropsEqual` to compare `prev.note.blocks === next.note.blocks` ($O(1)$ identity check).
  - [x] Updated `NoteGridContainer` and `search.tsx` to handle `NoteWithBlocks[]`.
- [x] Verification:
  - [x] Verified zero TypeScript compilation errors (`tsc -p apps/mobile/tsconfig.json --noEmit` and `tsc -p apps/api/tsconfig.json --noEmit`).

---

## 📜 Infinite Drawer Setup & Recent Notes Feed — 2026-10-27
* **Status**: Completed
* **Scope**: Progressive infinite rendering for the Recent Notes feed in the root drawer using `onScrollEndDrag` + `onMomentumScrollEnd` gesture detection, dynamic SQLite limit expansion via `useInfiniteRecentNotes`, reactive Drizzle live updates, and ActivityIndicator loading state.

- [x] Task 1: Progressive query hook `useInfiniteRecentNotes` in `apps/mobile/src/lib/queries/notes.ts`
- [x] Task 2: Gesture detection (`onScrollEndDrag` & `onMomentumScrollEnd`) and coordinated pagination state in `apps/mobile/src/components/root-custom-drawer-content.tsx`
- [x] Task 3: Infinite rendering & loading footer in `apps/mobile/src/components/recent-notes.tsx`
- [x] Task 4: Verification via TypeScript compilation and manual checking

---

## ✨ Modern UI/UX Home Screen Overhaul — 2026-10-28
* **Status**: Completed
* **Scope**: Top sticky header with drawer trigger and live sync pill, editorial greeting with localized day/date, 4-pill quick capture action bar (Note, Checklist, Audio, Photo), compact glance pills using `useNotesStats()` and `useLiveFolders()`, and dual-feed layout (horizontal pinned highlights + vertical recent activity list).

- [x] Task 1: Dedicated `HomeHeader` component with drawer trigger, brand text, sync indicator, search, and user avatar
- [x] Task 2: `QuickCaptureBar` with direct actions for blank note, checklist, audio recording, and photo capture
- [x] Task 3: `HomeGlancePills` for accurate, real-time note and folder statistics (replacing the 5-note query limit bug)
- [x] Task 4: Refactor `HomeScreen` with editorial greeting, unified `px-4` padding, daily focus card, and dual feed (pinned carousel + vertical recent list)
- [x] Task 5: Verification via TypeScript compilation and layout checks

---

## 🛠️ Desktop Code Reduction, Pitfall Remediation & Media Pipeline Hardening — 2026-11-10
* **Status**: Completed
* **Scope**: High-percentage LoC reduction (~1,200+ lines removed across `apps/desktop/src`), unified Edit/Preview modular block rendering (`NoteBlocksSection.tsx`), diff-only `saveBlocksForNote` outbox persistence, debounce unmount flush on note switch, RFC 4122 UUID standardization (`crypto.randomUUID()`), and media upload pipeline hardening.

- [x] Task 1: Flush dirty debounced note & block edits on `EditorPane` unmount (`pendingNotePatchRef`, `pendingBlocksRef`)
- [x] Task 2: Fix `createNewNote` foreign-key pitfall on `reminders` filter view and remove duplicate `syncManager.init()` call from `App.tsx`
- [x] Task 3: Refresh `loadRemindersCount()` on sync completion and `ReminderDialog` changes
- [x] Task 4: Standardize IDs with `crypto.randomUUID()` and implement diff-only `saveBlocksForNote` with orphaned media upload cancellation
- [x] Task 5: Consolidate `EditorPane.tsx` + `NoteBlocksSection.tsx`, `SyncOutboxDialog.tsx`, `AuthSheet.tsx`, `ReminderDialog.tsx`, `db/client.ts`, `seed.ts`, and `lib/queries/*.ts`
- [x] Task 6: Add `$APPDATA/media/**` Tauri FS permissions (`capabilities/default.json`) and `assetProtocol` (`tauri.conf.json`, `Cargo.toml`)
- [x] Task 7: Preserve reconciled cloud `url` in `saveBlocksForNote`, notify `EditorPane` via `onMediaUploaded`, use `onConflictDoNothing` + `retryMediaUpload`, and classify transient upload failures via `classifySyncPushFailure`
- [x] Task 8: Extract `MediaThumb` with per-item `useMediaUploadProgress(item.id)` subscription and read stored `metadata.mimeType` in `upload-service.ts`
- [x] Task 9: End-to-end TypeScript (`tsc --noEmit`) and production bundle (`vite build`) verification



## Shared utilities migration (api / mobile / desktop)
- [x] API deploys as the rspack bundle on Vercel (`@repo/*` runtime imports work)
- [x] Batch 1: `normalizeListType`, `parseBackground`, `parseJsonSafe`, `CHECKBOX_LINE_RE`, `MEDIA_UPLOAD_CONSTANTS` moved to `@repo/types` / `@repo/utils` with `bun test` specs
- [x] Batch 2: shared enum arrays (feedback, reminder repeats, share access, block/list types, media kinds/folders) consumed by api DTOs
- [x] Batch 3 spike: mobile/desktop sync copies diverge too much, so no extraction
