# Plan: Scheduled Tasks & Interactive Clarifying Sheet

> **Spec Reference**: [`docs/features/scheduled-tasks-and-jobs.md`](../../docs/features/scheduled-tasks-and-jobs.md)  
> **Status**: Implemented (Pending QStash Dashboard Link & Manual E2E)  
> **Goal**: Ship chat-first Scheduled Tasks backed by Upstash QStash + Expo Push, paired with a reusable client-interactive `askUserQuestions` bottom sheet so the agent collects missing schedule details (time, frequency, focus) cleanly before creating a schedule bound to the current conversation.

---

## Architecture Summary

| Concern | Decision |
|---|---|
| **Scheduler** | **Upstash QStash** calling a single signed `POST /api/v1/jobs/scheduled/execute` endpoint in `apps/api` (zero new worker deployment) |
| **Delivery** | **Bound `ChatConversation` + Expo Push** — each scheduled run appends an assistant message to the schedule's own chat thread; tapping push or `View chat` opens that thread |
| **Clarifying UI** | **Reusable `askUserQuestions` tool** (AI SDK v7 client-side tool without `execute`) driving an interactive multi-step bottom sheet usable for schedules and any ambiguous chat request |
| **Schedule Management** | **Chat-first** (create & update by prompting in the thread) + **`Scheduled` screen** in Drawer (active list, `...` menu, `Suggested` auto-submit starters, bottom composer) + **compact Preview/Edit sheet** (`Title`, `Prompt`, `Recurring`/`When`/`Time`, `Pause`, `Delete`) |
| **Recurrence & Guardrails** | `once` · `daily` · `weekly` · `monthly` (no raw cron UI), auto-detected device IANA timezone (`x-user-timezone`), auto-pause after 3 consecutive failures, max 10 active schedules per user |

---

## Phase 1: Shared Contracts & Recurrence Compiler (`packages/types`, `packages/utils`)

- [x] **1.1** Add schedule & clarifying-question types in `packages/types/src/schedules.ts` (exported from `packages/types/src/index.ts`):
  - `ScheduleRecurrence`: `'once' | 'daily' | 'weekly' | 'monthly'`
  - `ScheduledJobStatus`: `'active' | 'paused' | 'completed'`
  - `ScheduledJobDTO`: `{ id, conversationId, title, prompt, recurrence, timeOfDay, daysOfWeek?, dayOfMonth?, runAt?, timezone, status, lastRunAt?, nextRunAt?, consecutiveFailures, createdAt, updatedAt }`
  - `ClarifyingQuestion`: `{ id, question, options: string[], multiSelect?: boolean, allowCustom?: boolean, skippable?: boolean }`
  - `ClarifyingQuestionOutput`: `{ answers: Record<string, string | string[] | null>, skipped?: boolean }`
- [x] **1.2** Add pure schedule utilities in `packages/utils/src/schedules.ts`:
  - `compileRecurrenceToCron({ recurrence, timeOfDay, daysOfWeek?, dayOfMonth?, timezone })` → QStash-compatible `CRON_TZ=<tz> <min> <hour> <dom> <mon> <dow>` string (for recurring) or Unix timestamp (for `once`).
  - `formatScheduleSubtitle(job)` → human-readable summary (`"Daily at 6:00 AM"`, `"Every Mon, Wed at 8:00 AM"`, `"Monthly on day 1 at 9:00 AM"`, `"Once · Dec 2 at 6:00 AM"`).
  - Unit tests covering timezone formatting, weekly/monthly edge cases, and `once` validation.

---

## Phase 2: Reusable `askUserQuestions` Interactive Sheet (`apps/api`, `apps/mobile`)

- [x] **2.1** Create `apps/api/src/modules/agent/tools/interactive.tools.ts`:
  - Register `askUserQuestions` as an AI SDK v7 **client-side tool** (defined with `description` + Zod `inputSchema` for `questions: ClarifyingQuestion[]`, **no `execute` function**) so `ToolLoopAgent` pauses cleanly and streams `state: "input-available"` to the client.
  - Wire into `createIkeenTools()` in `apps/api/src/modules/agent/tools/index.ts` (excluded automatically during headless scheduled runs).
  - Add concise prompt rule in `apps/api/src/modules/agent/prompts/segments.ts`: when a user request is missing essential parameters (e.g., schedule time, recurrence, focus areas), call `askUserQuestions` with 1–4 short focused questions instead of guessing or asking a wall of text.
- [x] **2.2** Build `apps/mobile/src/components/chat/clarifying-question-sheet.tsx`:
  - Native bottom sheet displaying one question at a time:
    - Header: Back `<` button (when index > 0), centered question title + `1 of N` progress subtitle, Close `×` button.
    - Body: Full-width rounded option pills — single-select advances immediately on tap; multi-select toggles a checkmark circle and advances via bottom `→` button.
    - Footer input row: `Type your own` text input with `Skip` (when empty and skippable) or blue `→` submit button.
- [x] **2.3** Wire into `apps/mobile/src/app/agent/index.tsx` and `apps/mobile/src/components/chat/agent-message-parser.ts`:
  - Detect pending `askUserQuestions` tool part (`state === 'input-available'`) on the latest assistant message and present `ClarifyingQuestionSheet`.
  - On submit/dismiss, call `addToolOutput({ tool: 'askUserQuestions', toolCallId, output })` and trigger continuation so the agent immediately completes the task (e.g., calls `createScheduledJob`).
  - Render completed `askUserQuestions` tool parts in `AgentStepTrace` as a compact step (`"Clarified requirements"` / `"Asking clarifying questions"`), never as a verbose card.

---

## Phase 3: Scheduled Jobs Schema, QStash Client & Headless Runner (`apps/api`)

- [x] **3.1** Add `ScheduledJob` model to `apps/api/prisma/schema.prisma` + generate migration:
  - Columns: `id`, `userId`, `conversationId` (FK → `ChatConversation`, `onDelete: Cascade`), `title`, `prompt`, `recurrence`, `cronExpression?`, `timeOfDay`, `daysOfWeek Int[]`, `dayOfMonth Int?`, `runAt DateTime?`, `timezone`, `status` (`active | paused | completed`), `externalScheduleId?`, `consecutiveFailures Int @default(0)`, `lastRunAt?`, `nextRunAt?`, `lastError?`, `createdAt`, `updatedAt`.
  - Indexes: `@@index([userId, status])`, `@@index([conversationId])`.
- [x] **3.2** Install `@upstash/qstash` in `apps/api` and add env vars (`QSTASH_URL`, `QSTASH_TOKEN`, `QSTASH_CURRENT_SIGNING_KEY`, `QSTASH_NEXT_SIGNING_KEY`) + `getScheduledJobExecuteUrl()` (reusing `API_URL`) to `apps/api/src/config/env.service.ts`.
- [x] **3.3** Create `apps/api/src/modules/jobs/qstash.service.ts`:
  - `upsertSchedule(job)` → creates QStash cron schedule (`CRON_TZ=...`) or one-off `publishJSON({ notBefore })` targeting `${API_URL}/api/v1/jobs/scheduled/execute`.
  - `deleteSchedule(externalScheduleId)` → idempotent cleanup (handles 404 gracefully).
  - `verifySignature(signature, rawBody, url)` → `@upstash/qstash` `Receiver` verification.
- [x] **3.4** Add `AgentService.runHeadlessTurn({ userId, conversationId, prompt })` in `apps/api/src/modules/agent/agent.service.ts`:
  - Loads conversation history (last 12 messages) + user memories.
  - Runs `ToolLoopAgent` non-streaming (`generate`) with `maxSteps: 6`, `maxOutputTokens: 2048`, and `askUserQuestions` stripped from the toolset.
  - Persists the assistant response into `ChatMessage` (with `parts`).
- [x] **3.5** Create `apps/api/src/modules/jobs/jobs.service.ts` and `jobs.controller.ts`:
  - Authenticated REST endpoints (`/api/v1/jobs/scheduled`):
    - `GET /api/v1/jobs/scheduled` — list user's jobs
    - `PATCH /api/v1/jobs/scheduled/:id` — update title/prompt/schedule (re-syncs QStash)
    - `POST /api/v1/jobs/scheduled/:id/pause` & `POST /api/v1/jobs/scheduled/:id/resume`
    - `DELETE /api/v1/jobs/scheduled/:id` — deletes QStash schedule + DB row
    - `POST /api/v1/jobs/scheduled/:id/run-now` — manual test execution
  - Enforce max **10 active schedules per user**.
  - Signed webhook endpoint `POST /api/v1/jobs/scheduled/execute` (guarded by `QStashSignatureGuard`, no JWT).

---

## Phase 4: Chat-First Schedule Tools & Timezone Context (`apps/api`, `apps/mobile`)

- [x] **4.1** Create `apps/api/src/modules/agent/tools/schedules.tools.ts`:
  - `createScheduledJob`, `updateScheduledJob`, `listScheduledJobs`, `toggleScheduledJob`.
- [x] **4.2** Register schedule tools in `createIkeenTools()` and wire `apps/mobile/src/components/chat/agent-message-parser.ts` + `chat-artifacts.tsx` with typed `schedule` artifact card.
- [x] **4.3** Send `x-user-timezone` header on mobile chat requests and expose `userTimezone` in `AgentService` `callOptions`.

---

## Phase 5: Mobile `Scheduled` Screen, Preview/Edit Sheet & Deep Links (`apps/mobile`)

- [x] **5.1** Add `apps/mobile/src/lib/api/jobs.api.ts` and `apps/mobile/src/hooks/use-scheduled-jobs.ts`.
- [x] **5.2** Create `apps/mobile/src/app/scheduled.tsx` and add **Scheduled** entry to `AppDrawerContent` and `AgentDrawerContent`.
- [x] **5.3** Create `apps/mobile/src/components/schedules/schedule-edit-sheet.tsx`.
- [x] **5.4** Wire Expo Push notification tap handler (`apps/mobile/src/app/_layout.tsx`) to navigate to `/agent?conversationId=<id>` when `data.type === 'scheduled_job'`.

---

## Phase 6: Verification & Quality Gates

- [x] **6.1** Unit tests (`schedules.utils.spec.ts` & `jobs.service.spec.ts`).
- [x] **6.2** Run `bun run check-types`, `bun --filter=@repo/api run test`, and `bun --filter=@repo/api run lint` with 0 errors.
- [ ] **6.3** Manual E2E flow (after linking Upstash QStash in Vercel Storage & running Prisma migration).
