# Plan: Scheduled Tasks & Interactive Clarifying Sheet

> **Spec Reference**: [`docs/features/scheduled-tasks-and-jobs.md`](../../docs/features/scheduled-tasks-and-jobs.md)  
> **Status**: Planned  
> **Goal**: Ship chat-first Scheduled Tasks backed by Upstash QStash + Expo Push, paired with a reusable client-interactive `askUserQuestions` bottom sheet so the agent collects missing schedule details (time, frequency, focus) cleanly before creating a schedule bound to the current conversation.

---

## Architecture Summary

| Concern | Decision |
|---|---|
| **Scheduler** | **Upstash QStash** calling a single signed `POST /api/v1/jobs/execute` endpoint in `apps/api` (zero new worker deployment) |
| **Delivery** | **Bound `ChatConversation` + Expo Push** — each scheduled run appends an assistant message to the schedule's own chat thread; tapping push or `View chat` opens that thread |
| **Clarifying UI** | **Reusable `askUserQuestions` tool** (AI SDK v7 client-side tool without `execute`) driving an interactive multi-step bottom sheet usable for schedules and any ambiguous chat request |
| **Schedule Management** | **Chat-first** (create & update by prompting in the thread) + **`Scheduled` screen** in Drawer (active list, `...` menu, `Suggested` auto-submit starters, bottom composer) + **compact Preview/Edit sheet** (`Title`, `Prompt`, `Recurring`/`When`/`Time`, `Pause`, `Delete`) |
| **Recurrence & Guardrails** | `once` · `daily` · `weekly` · `monthly` (no raw cron UI), auto-detected device IANA timezone (`x-user-timezone`), auto-pause after 3 consecutive failures, max 10 active schedules per user |

---

## Phase 1: Shared Contracts & Recurrence Compiler (`packages/types`, `packages/utils`)

- [ ] **1.1** Add schedule & clarifying-question types in `packages/types/src/schedules.ts` (exported from `packages/types/src/index.ts`):
  - `ScheduleRecurrence`: `'once' | 'daily' | 'weekly' | 'monthly'`
  - `ScheduledJobStatus`: `'active' | 'paused' | 'completed'`
  - `ScheduledJobDTO`: `{ id, conversationId, title, prompt, recurrence, timeOfDay, daysOfWeek?, dayOfMonth?, runAt?, timezone, status, lastRunAt?, nextRunAt?, consecutiveFailures, createdAt, updatedAt }`
  - `ClarifyingQuestion`: `{ id, question, options: string[], multiSelect?: boolean, allowCustom?: boolean, skippable?: boolean }`
  - `ClarifyingQuestionOutput`: `{ answers: Record<string, string | string[] | null>, skipped?: boolean }`
- [ ] **1.2** Add pure schedule utilities in `packages/utils/src/schedules.ts`:
  - `compileRecurrenceToCron({ recurrence, timeOfDay, daysOfWeek?, dayOfMonth?, timezone })` → QStash-compatible `CRON_TZ=<tz> <min> <hour> <dom> <mon> <dow>` string (for recurring) or Unix timestamp (for `once`).
  - `formatScheduleSubtitle(job)` → human-readable summary (`"Daily at 6:00 AM"`, `"Every Mon, Wed at 8:00 AM"`, `"Monthly on day 1 at 9:00 AM"`, `"Once · Dec 2 at 6:00 AM"`).
  - Unit tests covering timezone formatting, weekly/monthly edge cases, and `once` validation.

---

## Phase 2: Reusable `askUserQuestions` Interactive Sheet (`apps/api`, `apps/mobile`)

- [ ] **2.1** Create `apps/api/src/modules/agent/tools/interactive.tools.ts`:
  - Register `askUserQuestions` as an AI SDK v7 **client-side tool** (defined with `description` + Zod `inputSchema` for `questions: ClarifyingQuestion[]`, **no `execute` function**) so `ToolLoopAgent` pauses cleanly and streams `state: "input-available"` to the client.
  - Wire into `createIkeenTools()` in `apps/api/src/modules/agent/tools/index.ts` (excluded automatically during headless scheduled runs).
  - Add concise prompt rule in `apps/api/src/modules/agent/prompts/segments.ts`: when a user request is missing essential parameters (e.g., schedule time, recurrence, focus areas), call `askUserQuestions` with 1–4 short focused questions instead of guessing or asking a wall of text.
- [ ] **2.2** Build `apps/mobile/src/components/chat/clarifying-question-sheet.tsx`:
  - Native bottom sheet (`OptionSheet` / modal surface) displaying one question at a time:
    - Header: Back `<` button (when index > 0), centered question title + `1 of N` progress subtitle, Close `×` button.
    - Body: Full-width rounded option pills — single-select advances immediately on tap; multi-select toggles a checkmark circle and advances via bottom `→` button.
    - Footer input row: `Type your own` text input with `Skip` (when empty and skippable) or blue `→` submit button.
- [ ] **2.3** Wire into `apps/mobile/src/app/agent/index.tsx` and `apps/mobile/src/components/chat/agent-message-parser.ts`:
  - Detect pending `askUserQuestions` tool part (`state === 'input-available'`) on the latest assistant message and present `ClarifyingQuestionSheet`.
  - On submit/dismiss, call `addToolOutput({ tool: 'askUserQuestions', toolCallId, output })` and trigger continuation so the agent immediately completes the task (e.g., calls `createScheduledJob`).
  - Render completed `askUserQuestions` tool parts in `AgentStepTrace` as a compact step (`"Clarified requirements"` / `"Asking questions"`), never as a verbose card.

---

## Phase 3: Scheduled Jobs Schema, QStash Client & Headless Runner (`apps/api`)

- [ ] **3.1** Add `ScheduledJob` model to `apps/api/prisma/schema.prisma` + generate migration:
  - Columns: `id`, `userId`, `conversationId` (FK → `ChatConversation`, `onDelete: Cascade`), `title`, `prompt`, `recurrence`, `cronExpression?`, `timeOfDay`, `daysOfWeek Int[]`, `dayOfMonth Int?`, `runAt DateTime?`, `timezone`, `status` (`active | paused | completed`), `externalScheduleId?`, `consecutiveFailures Int @default(0)`, `lastRunAt?`, `nextRunAt?`, `lastError?`, `createdAt`, `updatedAt`.
  - Indexes: `@@index([userId, status])`, `@@index([conversationId])`.
- [ ] **3.2** Install `@upstash/qstash` in `apps/api` and add env vars (`QSTASH_TOKEN`, `QSTASH_CURRENT_SIGNING_KEY`, `QSTASH_NEXT_SIGNING_KEY`, `API_PUBLIC_URL`) to `apps/api/src/config/env.service.ts`.
- [ ] **3.3** Create `apps/api/src/modules/jobs/qstash.service.ts`:
  - `upsertSchedule(job)` → creates QStash cron schedule (`CRON_TZ=...`) or one-off `publishJSON({ notBefore })` targeting `${API_PUBLIC_URL}/api/v1/jobs/execute`.
  - `deleteSchedule(externalScheduleId)` → idempotent cleanup (handles 404 gracefully).
  - `verifySignature(signature, rawBody, url)` → `@upstash/qstash` `Receiver` verification.
- [ ] **3.4** Add `AgentService.runHeadlessTurn({ userId, conversationId, prompt })` in `apps/api/src/modules/agent/agent.service.ts`:
  - Loads conversation history (last N messages) + user memories.
  - Runs `ToolLoopAgent` non-streaming (`generate`) with `maxSteps: 6`, `maxOutputTokens: 2048`, and `askUserQuestions` stripped from the toolset.
  - Persists the assistant response into `ChatMessage` (with `parts`) and bumps `ChatConversation.updatedAt`.
- [ ] **3.5** Create `apps/api/src/modules/jobs/jobs.service.ts` and `jobs.controller.ts`:
  - Authenticated REST endpoints:
    - `GET /api/v1/jobs` — list user's jobs
    - `PATCH /api/v1/jobs/:id` — update title/prompt/schedule (re-syncs QStash)
    - `POST /api/v1/jobs/:id/pause` & `POST /api/v1/jobs/:id/resume`
    - `DELETE /api/v1/jobs/:id` — deletes QStash schedule + DB row
    - `POST /api/v1/jobs/:id/run-now` — manual test execution
  - Enforce max **10 active schedules per user**.
  - Signed webhook endpoint `POST /api/v1/jobs/execute` (guarded by `QStashSignatureGuard`, no JWT):
    - Verifies job exists and `status === 'active'`.
    - Calls `AgentService.runHeadlessTurn()`.
    - Sends Expo Push via `PushNotificationService` (`title: job.title`, `body: concise preview`, `data: { type: 'scheduled_job', conversationId: job.conversationId, jobId: job.id }`).
    - Updates `lastRunAt`, resets `consecutiveFailures = 0`, marks `once` jobs `completed`.
    - On error: increments `consecutiveFailures`; at `3`, sets `status = 'paused'`, removes QStash schedule, and pushes a failure alert to the user.

---

## Phase 4: Chat-First Schedule Tools & Timezone Context (`apps/api`, `apps/mobile`)

- [ ] **4.1** Create `apps/api/src/modules/agent/tools/schedules.tools.ts`:
  - `createScheduledJob({ title, prompt, recurrence, timeOfDay, daysOfWeek?, dayOfMonth?, runAt?, timezone? })` — binds to current `conversationId` and updates conversation title if still default (`"New Brainstorm"`).
  - `updateScheduledJob({ jobId?, title?, prompt?, recurrence?, timeOfDay?, daysOfWeek?, dayOfMonth?, runAt? })` — defaults `jobId` to the schedule bound to the current `conversationId` so users can simply say *"Move this to 7am"* or *"Also include weather"* in the thread.
  - `listScheduledJobs()`
  - `toggleScheduledJob({ jobId?, action: 'pause' | 'resume' | 'delete' })`
- [ ] **4.2** Register schedule tools in `createIkeenTools()` and wire `apps/mobile/src/components/chat/agent-message-parser.ts` + `chat-artifacts.tsx`:
  - Compact step trace labels (`"Scheduled task"`, `"Updated schedule"`).
  - Typed `ChatArtifact` variant (`kind: "schedule"`, `{ jobId, title, subtitle, status }`) emitted from `createScheduledJob` / `updateScheduledJob` outputs, rendering a clean inline schedule card at the bottom of the assistant message (calendar icon, title, `"Daily at 12:00 PM"`, `...` menu; tapping opens `ScheduleEditSheet`).
- [ ] **4.3** Send `x-user-timezone` header (`Intl.DateTimeFormat().resolvedOptions().timeZone`) on mobile chat requests (`apps/mobile/src/app/agent/index.tsx`) and expose `userTimezone` in `AgentService` `callOptions` so schedules default accurately to the user's local timezone.

---

## Phase 5: Mobile `Scheduled` Screen, Preview/Edit Sheet & Deep Links (`apps/mobile`)

- [ ] **5.1** Add `apps/mobile/src/lib/api/jobs.api.ts` and `apps/mobile/src/hooks/use-scheduled-jobs.ts` (React Query list + optimistic pause/resume/update/delete mutations).
- [ ] **5.2** Create `apps/mobile/src/app/scheduled.tsx` (root `<Stack>` screen with native header + `<AppBackgroundSurface />`) and add a **Scheduled** entry to the navigation Drawer:
  - **Active / Paused List**: Clean rows with calendar icon, title, subtitle (`"Daily at 6:00 AM"` or `"Paused · Daily at 6:00 AM"`), and `...` menu (`View chat`, `Pause`/`Resume`, `Delete`). Tapping the row opens `ScheduleEditSheet`.
  - **Suggested Section**: 4 concise static starters (e.g., *"Daily itinerary & reminders brief"*, *"Daily tech & AI brief"*, *"Create a 20 min daily workout"*, *"Weekly notes & tasks recap"*). Tapping `+` opens a new chat thread and **auto-submits the starter prompt** immediately so the agent runs and invokes `askUserQuestions`.
  - **Bottom Composer**: `"Schedule a task..."` input bar that navigates to a new `/agent` thread and submits the prompt immediately.
- [ ] **5.3** Create `apps/mobile/src/components/schedules/schedule-edit-sheet.tsx`:
  - Matches compact preview/edit anatomy:
    - Header: `×` Close | `Edit` title | `↑` Save button (enabled when dirty).
    - `Title` input + `Prompt` multiline input.
    - Grouped card with 3 rows: `Recurring` (`Once` / `Daily` / `Weekly` / `Monthly`), `When` (date/day picker), `Time` (native time picker).
    - Bottom buttons: `Pause` (or `Resume`) pill + destructive `Delete` pill.
- [ ] **5.4** Wire Expo Push notification tap handler (`apps/mobile/src/lib/notifications/`) to navigate to `/agent?conversationId=<id>` when `data.type === 'scheduled_job'`.

---

## Phase 6: Verification & Quality Gates

- [ ] **6.1** Unit tests:
  - `packages/utils`: cron compilation & subtitle formatting across timezones.
  - `apps/api`: `JobsService` CRUD + 10-job cap, `QStashSignatureGuard`, headless execution + 3-failure auto-pause, schedule agent tools.
- [ ] **6.2** Run `bun run check-types`, `bun --filter=@repo/api run test`, and `bun run lint` with 0 errors.
- [ ] **6.3** Manual E2E flow:
  1. Prompt *"I need a daily schedule for my itinerary"* → `ClarifyingQuestionSheet` pops up for time & focus → submit → schedule created & bound to current thread.
  2. Trigger `Run Now` (or wait for QStash) → assistant response appears in the thread + Expo Push arrives → tapping push opens the thread.
  3. Prompt *"Change this to 7:30 AM and keep it under 5 bullets"* inside the thread → `updateScheduledJob` updates schedule & QStash.
  4. Open Drawer → `Scheduled` → test `...` menu (`View chat`, `Pause`, `Delete`), Preview/Edit sheet, and tapping a `Suggested` starter (`+` auto-submits into a new chat).
