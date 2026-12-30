# Scheduled Tasks & Interactive Clarifying Sheet

> **Status**: Planned  
> **Implementation Plan**: [`.agents/plans/scheduled-tasks-and-clarifying-sheet.md`](../../.agents/plans/scheduled-tasks-and-clarifying-sheet.md)  
> **Scope**: `packages/types`, `packages/utils`, `apps/api`, `apps/mobile`

---

## 1. Overview

Scheduled Tasks let users automate recurring or one-off AI briefings, check-ins, and workspace routines directly from chat.

The workflow is **chat-first**:
1. A user prompts *"I need a daily schedule for my itinerary"* (from any chat, the `Scheduled` screen composer, or by tapping a `Suggested` starter).
2. If essential details are missing (time of day, frequency, focus areas), the agent invokes the reusable **`askUserQuestions`** tool, presenting a clean multi-step clarifying sheet in chat.
3. Once answered, the agent calls `createScheduledJob`, binding the schedule directly to the **current conversation**.
4. When the schedule fires, **Upstash QStash** calls `apps/api` to run a headless agent turn, appends the result to that conversation, and sends an **Expo Push** notification that deep-links straight into the thread.
5. Future updates happen naturally by prompting inside that thread (*"Move this to 7:30 AM"*), while a lightweight **Preview/Edit sheet** handles quick inspection, time tweaks, Pause/Resume, and Delete.

---

## 2. Architecture

```mermaid
flowchart LR
  User["Mobile Chat / Scheduled Screen"] -->|"Prompt + x-user-timezone"| API["apps/api (AgentService)"]
  API -->|"Missing info: askUserQuestions"| Sheet["ClarifyingQuestionSheet"]
  Sheet -->|"addToolOutput"| API
  API -->|"createScheduledJob"| DB["PostgreSQL (ScheduledJob)"]
  API -->|"Upsert cron / one-off"| QStash["Upstash QStash"]
  QStash -->|"Signed POST /api/v1/jobs/scheduled/execute"| Runner["JobsController + Headless Agent"]
  Runner -->|"Append ChatMessage"| DB
  Runner -->|"Deep-link push"| Push["Expo Push -> /agent?conversationId=..."]
```

### Why This Setup
- **Single execution provider (Upstash QStash)**: Zero separate worker deployment or second runtime. QStash natively handles `CRON_TZ` per-user timezones, one-off `notBefore` delivery, cryptographic request signing, and automatic retries.
- **Bound `ChatConversation`**: Every schedule owns the conversation where it was created. Runs accumulate cleanly in one thread, and follow-up edits in chat automatically have full context.
- **Reusable `askUserQuestions` tool**: Implemented as a standard AI SDK v7 client-side tool (no server `execute` function). Works for missing schedule parameters *and* any ambiguous request across iKeen chat.

---

## 3. Data Model

### `ScheduledJob` (Prisma — `apps/api/prisma/schema.prisma`)

```prisma
model ScheduledJob {
  id                  String    @id @default(cuid())
  userId              String
  conversationId      String
  title               String    @db.VarChar(120)
  prompt              String    @db.Text
  recurrence          String    @db.VarChar(20) // 'once' | 'daily' | 'weekly' | 'monthly'
  cronExpression      String?   @db.VarChar(100)
  timeOfDay           String    @db.VarChar(5)  // 'HH:mm' in user's timezone
  daysOfWeek          Int[]     @default([])    // 0-6 (Sun-Sat) for weekly
  dayOfMonth          Int?                      // 1-28 for monthly
  runAt               DateTime?                 // Exact UTC timestamp for 'once'
  timezone            String    @default("UTC") @db.VarChar(64)
  status              String    @default("active") @db.VarChar(20) // 'active' | 'paused' | 'completed'
  externalScheduleId  String?   @db.VarChar(128)
  consecutiveFailures Int       @default(0)
  lastRunAt           DateTime?
  nextRunAt           DateTime?
  lastError           String?   @db.Text
  createdAt           DateTime  @default(now())
  updatedAt           DateTime  @updatedAt

  user         User             @relation(fields: [userId], references: [id], onDelete: Cascade)
  conversation ChatConversation @relation(fields: [conversationId], references: [id], onDelete: Cascade)

  @@index([userId, status])
  @@index([conversationId])
  @@map("scheduled_jobs")
}
```

### Guardrails
- **Per-user cap**: Maximum **10 active schedules** per user.
- **Headless execution budget**: `maxSteps: 6`, `maxOutputTokens: 2048` (comfortably within Vercel serverless timeouts).
- **Failure protection**: After **3 consecutive failures**, the job automatically transitions to `paused`, deletes its QStash schedule, and sends an Expo Push alert.
- **Timezone**: Auto-detected on mobile via `Intl.DateTimeFormat().resolvedOptions().timeZone` and passed via `x-user-timezone`.

---

## 4. Agent Tools & Interactive Flow

### 4.1 `askUserQuestions` (Client-Interactive Tool)
- Defined in `apps/api/src/modules/agent/tools/interactive.tools.ts` with no `execute` handler.
- Input schema: `questions` array (1–4 items), each with `{ id, question, options: string[], multiSelect?: boolean, allowCustom?: boolean, skippable?: boolean }`.
- When called, `ToolLoopAgent` halts the step and streams `state: "input-available"`.
- Mobile presents **`ClarifyingQuestionSheet`**:
  - Stepper header (`1 of N`) with Back `<` and Close `×`.
  - Selectable rounded option rows (single-select auto-advances; multi-select shows checkmarks + submit `→`).
  - Bottom `Type your own` input with `Skip` / `→`.
- Submitting calls `addToolOutput` and automatically resumes the agent turn to finish creating the schedule.
- Excluded from headless scheduled runs so background jobs never stall waiting for user input.

### 4.2 Schedule Tools (`apps/api/src/modules/agent/tools/schedules.tools.ts`)
| Tool | Purpose |
|---|---|
| `createScheduledJob` | Creates a schedule bound to the current `conversationId`, registers it with QStash, and titles default conversations. |
| `updateScheduledJob` | Updates title, prompt, time, or recurrence (defaults to the schedule bound to the current thread) and re-syncs QStash. |
| `listScheduledJobs` | Lists the user's active and paused schedules. |
| `toggleScheduledJob` | Pauses, resumes, or deletes a schedule (defaults to the current thread's schedule) and syncs QStash. |

---

## 5. API Surface (`apps/api/src/modules/jobs/`)

All schedule mutations (create, edit, pause, resume, delete) execute through chat agent tools (`createScheduledJob`, `updateScheduledJob`, `toggleScheduledJob`). Only read, manual dev run, and QStash webhook endpoints are exposed over HTTP:

| Method | Path | Auth | Purpose |
|---|---|---|---|
| `GET` | `/api/v1/jobs/scheduled` | JWT | List user's schedules & hydrate Preview/Edit sheet |
| `POST` | `/api/v1/jobs/scheduled/:id/run-now` | JWT | Manual dev/testing headless run trigger |
| `POST` | `/api/v1/jobs/scheduled/execute` | QStash Signature | Webhook invoked by QStash to execute a due job |

---

## 6. Mobile UI & Navigation (`apps/mobile`)

1. **`Scheduled` Screen (`apps/mobile/src/app/scheduled.tsx`)**
   - Accessible from both the main Drawer and Chat Drawer (root `<Stack>` with native header + `<AppBackgroundSurface />`).
   - **Your Schedules**: Clean cards displaying title, formatted cadence (`"Daily at 6:00 AM"` or `"Paused"`), and a `...` `OptionSheet` (`View chat`, `Pause`/`Resume`, `Run now`, `Delete`). Pause, Resume, Delete, and Edit route into the schedule's chat thread and auto-submit the mutation prompt.
   - **Suggested**: 4 static starter templates below the list. Tapping `+` opens a new chat thread and **immediately submits** the starter prompt (`prompt` + `autoSend: "1"`).
   - **Bottom Composer**: `"Schedule a task..."` input bar that creates a new chat thread and submits immediately.

2. **Inline Schedule Card in Chat (`apps/mobile/src/components/chat/chat-artifacts.tsx`)**
   - Emitted on `createScheduledJob`, `updateScheduledJob`, and `toggleScheduledJob` (`pause`/`resume`).
   - Shows calendar icon, title, formatted cadence (or `"Paused"`, and `"Edited"` on earlier superseded cards in the same thread), plus a `...` `OptionSheet` (`View all`, `Pause`/`Resume`, `Delete`).
   - Tapping the card body opens `ScheduleEditSheet`.

3. **Preview / Edit Sheet (`apps/mobile/src/components/schedules/schedule-edit-sheet.tsx`)**
   - Built on native **`OptionSheet`** (`@expo/ui/community/bottom-sheet`) with `@expo/ui/community/datetime-picker`:
     - Header: `×` Close · `Edit` · `↑` Save
     - `Title` field + `Prompt` multiline preview/input
     - Grouped card: `Recurring` (`Once` / `Daily` / `Weekly` / `Monthly`), `When` (date picker), `Time` (time picker)
     - Actions: `Pause`/`Resume` + destructive `Delete`
   - Submitting edits, Pause/Resume, or Delete closes the sheet and **sends a concise natural prompt into chat** so the agent performs the mutation.

4. **Push Notification Deep-Linking**
   - Tapping a scheduled run notification navigates directly to `/agent?conversationId=<id>` showing the freshly appended response.
