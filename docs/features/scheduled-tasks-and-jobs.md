# iKeen Scheduled Tasks & Automated Jobs — Architecture, Services & UX Specification

> **Status:** Production-Ready Feature & Infrastructure Specification
> **Scope:** `packages/types`, `apps/api` (`src/modules/jobs/`, `src/modules/agent/`, `src/modules/notifications/`), `apps/mobile`, `apps/desktop`, External Job Runner (`Trigger.dev` / `Upstash QStash`)
> **Production Context:** `apps/api` runs on **Vercel Serverless Functions** (`api.ikeen.leslychuo.me`) backed by **Prisma Postgres** (`pooled.db.prisma.io`), **Ably** realtime, **Expo Push Notifications** (`expo-server-sdk`), **Vercel AI SDK v7**, and **Composio**.

---

## 1. Executive Summary & Architectural Reality Check

Because `apps/api` is deployed as **stateless Vercel Serverless Functions**:
- **In-process schedulers (`@nestjs/schedule`, `node-cron`, `setInterval`) do NOT work reliably** — serverless instances freeze and terminate between requests.
- **Multi-step AI agent jobs** (web research, summarizing 20 notes, calling Composio integrations, generating images) routinely take **15–120+ seconds**, risking serverless function timeouts, cold-start failures, and duplicate executions without durable retries.
- **Per-user dynamic schedules** (e.g., *"Run `@researcher` every weekday at 7:30 AM Africa/Douala"* or *"Fire a reminder push at 14:15 UTC"*) cannot be expressed in static `vercel.json` cron arrays.

Therefore, iKeen requires a **purpose-built external scheduling & durable execution layer** that integrates cleanly with NestJS, Prisma Postgres, Agent Orchestra, Ably, and Expo Push.

---

## 2. External Platform & Service Evaluation (2026 Landscape)

| Platform | Execution Model | Dynamic Per-User Schedules | Max Duration & AI Suitability | Retries, DLQ & Observability | Pricing Profile (2026) | Verdict for iKeen |
| --- | --- | --- | --- | --- | --- | --- |
| **Trigger.dev v4** | Runs your TypeScript tasks on managed Firecracker workers (no Vercel timeout) | Yes — imperative `schedules.create()` with IANA timezones & deduplication keys | **Unlimited** (durable steps, waits, long AI SDK loops, Realtime progress) | Automatic exponential retries, concurrency queues, full trace dashboard, AI SDK spans | Free tier → Hobby ($10–$20/mo compute-per-second) → Pro ($40+/mo) | **Recommended Primary** for AI Agent Jobs & multi-step workflows |
| **Upstash QStash** | Serverless HTTP scheduler/queue that POSTs signed requests to `apps/api` | Yes — REST/SDK `schedules.create()` + one-shot `delay` / `notBefore` | Bounded by `apps/api` Vercel function timeout (~60s–300s) | Built-in retries, Dead Letter Queue (DLQ), cryptographic `Upstash-Signature`, deduplication | Generous free tier (500 msg/day) → Pay-as-you-go ($1 per 100k msgs) | **Recommended Fast Path / Phase 1** for <60s jobs, reminder dispatch, and webhooks |
| **Inngest** | Event-driven durable functions invoking endpoints inside `apps/api` | Yes — event triggers + cron + `step.sleepUntil()` | Multi-step durable via HTTP step checkpointing | Strong retries, concurrency, flow control, local dev server | Free (50k executions) → steep jump to $99/mo Pro | Strong alternative, but $0 → $99 pricing cliff & April 2026 scheduling delay incident make Trigger.dev preferable |
| **Vercel Cron Jobs** | Static `vercel.json` cron hitting your API route | **No** (static deploy-time crons only; Hobby limited to 1×/day) | Bounded by Vercel function timeout | **None** (no retries, no DLQ, no per-user timezone crons) | Bundled with Vercel | **Not suitable** for user-created schedules; only usable for a coarse system sweeper |
| **Cloudflare Workflows / Cron** | Edge workers + durable steps | Via Worker + DO/KV | Long-running via step checkpoints | Retries & state | Very low cost | Adds a second runtime ecosystem outside NestJS/Prisma Node |
| **BullMQ / pg-boss (Self-Hosted)** | Persistent Redis or Postgres worker on Railway / Fly.io / Render | Yes (unlimited) | Unlimited | Full control | ~$5–$20/mo always-on worker + ops burden | Viable later at very high volume; unnecessary ops overhead today |

### 2.1 Recommended Hybrid Architecture

1. **Phase 1 (Zero-Infra Fast Path — Upstash QStash):**
   - Ideal for exact-time **Reminder Push Dispatch**, **Daily/Weekly Note Digests**, and **short (<45s) Agent Prompts**.
   - Zero extra deployment pipeline: `apps/api` exposes `POST /api/v1/jobs/execute` verified with `@upstash/qstash` `Receiver`.
2. **Phase 2 (Durable AI Workers — Trigger.dev v4):**
   - Add a `jobs/` (or `apps/worker/`) Trigger.dev workspace in the monorepo that imports `@repo/types`, `@repo/utils`, and Prisma Client.
   - Handles **long-running Agent Orchestra jobs** (multi-agent delegation, deep web research, batch note indexing, Composio sync workflows) with zero Vercel timeout risk, live progress streaming via Trigger.dev Realtime / Ably, and per-user concurrency queues.
3. **Supporting External Services (Already in iKeen or Optional):**
   - **Ably** *(already integrated)* — broadcasts `job.run.started`, `job.run.progress`, `job.run.completed` events to mobile/desktop clients in real time.
   - **Expo Push Service** *(already integrated via `PushNotificationService`)* — delivers completion summaries, morning briefings, and failure alerts with deep-link URLs (`ikeen://notes/<id>` or `ikeen://agent?conversationId=<id>`).
   - **Composio** *(already integrated via `ComposioService`)* — lets scheduled agents interact with Gmail, Google Calendar, Slack, GitHub, and Linear.
   - **Resend** *(optional add-on)* — email delivery target for weekly digests and executive briefings.
   - **Sentry** *(recommended)* — captures unhandled worker exceptions and alerts on elevated failure rates.

---

## 3. Data Model & Configuration Schema

### 3.1 Prisma Schema (`apps/api/prisma/schema.prisma`)

```prisma
enum JobTriggerType {
  cron      // Standard 5-field cron expression + IANA timezone
  once      // Single future ISO timestamp (runAt)
  interval  // Fixed interval in minutes (clamped >= 15 min for AI jobs)
  event     // Reactive trigger (note.created, folder.updated, reminder.completed, webhook)
}

enum JobActionType {
  agent_prompt      // Run an AgentProfile headlessly with a prompt
  workspace_digest  // Summarize recent notes & upcoming reminders
  reminder_dispatch // Server-side push delivery for due reminders
  composio_sync     // Run a scoped external app workflow (e.g. Calendar -> daily note)
}

enum JobDeliveryTarget {
  create_note       // Creates a new note in targetFolderId
  append_to_note    // Appends a dated block to targetNoteId
  chat_thread       // Posts result into a dedicated/linked ChatConversation
  push_notification // Sends Expo Push notification with summary + deep link
  email_digest      // Optional Resend email delivery
}

enum JobStatus {
  active
  paused
  completed // For one-shot jobs that finished
  failed_paused // Auto-paused by circuit breaker after N consecutive failures
}

enum JobRunStatus {
  queued
  running
  succeeded
  failed
  cancelled
}

model ScheduledJob {
  id                   String              @id @default(cuid())
  userId               String              @map("user_id")
  name                 String              @db.VarChar(120)
  description          String?             @db.VarChar(300)
  status               JobStatus           @default(active)

  // Trigger configuration
  triggerType          JobTriggerType      @map("trigger_type")
  cronExpression       String?             @map("cron_expression") @db.VarChar(100)
  timezone             String              @default("UTC") @db.VarChar(64) // IANA e.g. "Africa/Douala"
  runAt                DateTime?           @map("run_at")
  intervalMinutes      Int?                @map("interval_minutes")
  eventName            String?             @map("event_name") @db.VarChar(80)
  eventFilter          Json?               @map("event_filter") // e.g. { folderId: "..." }

  // External scheduler reference (QStash scheduleId or Trigger.dev scheduleId)
  externalProvider     String              @default("qstash") @map("external_provider") @db.VarChar(32)
  externalScheduleId   String?             @map("external_schedule_id") @db.VarChar(160)

  // Action & Agent binding
  actionType           JobActionType       @map("action_type")
  agentId              String?             @map("agent_id") // Links to AgentProfile (Agent Orchestra)
  prompt               String?             @db.Text
  actionConfig         Json?               @map("action_config") // maxSteps, modelOverride, quietHours
  deliveryTargets      JobDeliveryTarget[] @map("delivery_targets")
  targetFolderId       String?             @map("target_folder_id")
  targetNoteId         String?             @map("target_note_id")
  targetConversationId String?             @map("target_conversation_id")

  // Governance & health
  consecutiveFailures  Int                 @default(0) @map("consecutive_failures")
  lastRunAt            DateTime?           @map("last_run_at")
  nextRunAt            DateTime?           @map("next_run_at")
  createdAt            DateTime            @default(now()) @map("created_at")
  updatedAt            DateTime            @updatedAt @map("updated_at")
  deletedAt            DateTime?           @map("deleted_at")

  user User     @relation(fields: [userId], references: [id], onDelete: Cascade)
  runs JobRun[]

  @@index([userId, status, deletedAt])
  @@index([nextRunAt, status])
  @@map("scheduled_jobs")
}

model JobRun {
  id              String       @id @default(cuid())
  jobId           String       @map("job_id")
  userId          String       @map("user_id")
  idempotencyKey  String       @unique @map("idempotency_key") @db.VarChar(128)
  externalRunId   String?      @map("external_run_id") @db.VarChar(160)
  status          JobRunStatus @default(queued)
  triggeredBy     String       @default("schedule") @map("triggered_by") @db.VarChar(32) // schedule | manual | event
  startedAt       DateTime?    @map("started_at")
  finishedAt      DateTime?    @map("finished_at")
  durationMs      Int?         @map("duration_ms")
  tokensUsed      Int?         @map("tokens_used")
  outputSummary   String?      @map("output_summary") @db.Text
  outputEntityRef Json?        @map("output_entity_ref") // { noteId?, conversationId? }
  errorMessage    String?      @map("error_message") @db.Text
  createdAt       DateTime     @default(now()) @map("created_at")

  job ScheduledJob @relation(fields: [jobId], references: [id], onDelete: Cascade)

  @@index([jobId, createdAt])
  @@index([userId, createdAt])
  @@map("job_runs")
}
```

### 3.2 Governance, Quotas & Safety Guardrails

| Guardrail | Default Rule | Why It Matters |
| --- | --- | --- |
| **Max Active Jobs / User** | 10 active schedules (Free) / 50 (Pro) | Prevents runaway LLM spend and scheduler spam. |
| **Minimum Interval (AI Jobs)** | `>= 15 minutes` (`*/15 * * * *`) | Blocks accidental per-minute LLM loops. |
| **Idempotency Keys** | `jobId + scheduledBucketIso` (unique on `JobRun`) | Guarantees at-most-once side effects (no duplicate notes or double pushes) across retries. |
| **Circuit Breaker** | Auto-pause (`failed_paused`) after **3 consecutive failures** + send 1 push alert | Stops broken prompts or expired Composio tokens from burning retries indefinitely. |
| **Step & Token Cap** | Hard cap `maxSteps <= 8` and `maxOutputTokens <= 2048` for headless runs | Bounds latency and cost per run. |
| **Signature Verification** | Verify `Upstash-Signature` JWT (QStash) or `x-trigger-signature` / Bearer secret | Prevents unauthorized public invocation of `POST /api/v1/jobs/execute`. |
| **Quiet Hours** | Optional user-configured window (e.g., 22:00–07:00 local) suppresses push notifications while still saving note outputs | Respects user attention without skipping background synthesis. |
| **Audit Logging** | Log every `create`, `pause`, `delete`, and `run` outcome in `AuditLog` with `actor: "scheduler"` | Full transparency in user activity history. |

---

## 4. End-to-End Execution Workflow

```mermaid
sequenceDiagram
  autonumber
  participant User as Mobile / Desktop UI
  participant API as NestJS JobsModule (apps/api)
  participant DB as Prisma Postgres
  participant Sched as Trigger.dev / QStash
  participant Agent as Headless AgentService
  participant Out as Notes / Push / Ably

  User->>API: POST /api/v1/jobs (name, cron, timezone, agentId, prompt, targets)
  API->>API: Validate cron, timezone, user quota & tool permissions
  API->>DB: Create ScheduledJob (status: active)
  API->>Sched: Register schedule (cron + tz + deduplicationKey)
  Sched-->>API: externalScheduleId
  API->>DB: Save externalScheduleId + computed nextRunAt
  API-->>User: 201 ScheduledJob

  Note over Sched: Scheduled fire time reached
  Sched->>API: Invoke task / POST /api/v1/jobs/execute (signed + idempotencyKey)
  API->>DB: Upsert JobRun by idempotencyKey (skip if already succeeded)
  API->>Out: Ably publish job.run.started
  API->>Agent: Execute headless run (AgentProfile + scoped tools + prompt)
  Agent-->>API: Structured output + token usage
  API->>Out: Deliver outputs (Create/Append Note, ChatMessage, Expo Push, Ably)
  API->>DB: Mark JobRun succeeded, reset consecutiveFailures=0, update lastRunAt/nextRunAt
```

---

## 5. Production Setup & Configuration

### 5.1 Environment Variables (`apps/api/src/config/env.schema.ts`)

```env
# --- Phase 1: Upstash QStash ---
QSTASH_URL="https://qstash.upstash.io"
QSTASH_TOKEN="<upstash-qstash-token>"
QSTASH_CURRENT_SIGNING_KEY="<signing-key-current>"
QSTASH_NEXT_SIGNING_KEY="<signing-key-next>"

# --- Phase 2: Trigger.dev v4 ---
TRIGGER_SECRET_KEY="tr_prod_..."
TRIGGER_PROJECT_REF="proj_..."

# --- Shared Execution Controls ---
JOBS_CALLBACK_BASE_URL="https://api.ikeen.leslychuo.me/api/v1"
JOBS_DEFAULT_MAX_STEPS="8"
JOBS_CIRCUIT_BREAKER_THRESHOLD="3"
```

### 5.2 API Endpoints (`apps/api/src/modules/jobs/`)

| Endpoint | Auth | Purpose |
| --- | --- | --- |
| `GET /api/v1/jobs` | `JwtAuthGuard` | List user's scheduled jobs with last run status and next fire time. |
| `POST /api/v1/jobs` | `JwtAuthGuard` | Create job, validate cron + timezone, register with QStash/Trigger.dev. |
| `PATCH /api/v1/jobs/:id` | `JwtAuthGuard` | Edit schedule, prompt, agent, or toggle `active` ↔ `paused` (syncs external schedule). |
| `DELETE /api/v1/jobs/:id` | `JwtAuthGuard` | Soft-delete job and remove schedule from QStash/Trigger.dev. |
| `POST /api/v1/jobs/:id/run` | `JwtAuthGuard` | Trigger an immediate manual **"Run Now"** execution (`triggeredBy: 'manual'`). |
| `GET /api/v1/jobs/:id/runs` | `JwtAuthGuard` | Paginated run history with status, duration, token count, error message, and output deep-link. |
| `POST /api/v1/jobs/execute` | `SchedulerSignatureGuard` | Signed webhook receiver for QStash / external trigger execution. |

### 5.3 Local Development Workflow
- **QStash Local:** Run `npx @upstash/qstash-cli dev` alongside `bun --filter=@repo/api run start:dev` (or expose local API via `cloudflared tunnel` / ngrok) to test signed callbacks locally.
- **Trigger.dev Local:** Run `bunx trigger.dev@latest dev` to execute tasks locally against your dev database with full step trace inspection at `http://localhost:3030`.

---

## 6. High-Value Built-In Job Templates

Ship **5 one-tap starter templates** so users get value in under 15 seconds without writing cron expressions:

| Template | Schedule Preset | Agent Persona | Delivery Target | What It Does |
| --- | --- | --- | --- | --- |
| **Morning Briefing** | Weekdays, 7:30 AM local | `@planner` | `push_notification` + `create_note` (`Daily Briefings/`) | Summarizes today's due reminders, unfinished checklist items from yesterday, and top 3 priorities. |
| **Weekly Workspace Review** | Sundays, 6:00 PM local | `@keen` | `create_note` (`Weekly Reviews/`) + `push_notification` | Synthesizes all notes edited in the past 7 days, highlights loose ends, and proposes next week's focus. |
| **Topic Research Radar** | Mondays & Thursdays, 9:00 AM | `@researcher` | `append_to_note` (tracked topic note) + `push_notification` | Runs web search for user's chosen topic (e.g., *"Expo SDK & React Native releases"*), appends only **new** cited updates. |
| **Study Flashcard Quiz** | Daily, 8:00 PM local | `@tutor` | `chat_thread` + `push_notification` | Picks 3 concepts from the user's bound `Study/` folder and starts an interactive quiz thread. |
| **Meeting Prep Digest** *(Composio)* | Weekdays, 8:00 AM local | `@planner` | `create_note` (`Meetings/`) | Pulls today's Google Calendar events via Composio, cross-references related iKeen notes, and drafts prep agendas. |

---

## 7. UI/UX Design & Components (Mobile & Desktop)

### 7.1 Navigation & Entry Points
1. **Drawer Navigation (`apps/mobile` & `apps/desktop`):** Add an **"Automations"** (or **"Scheduled Tasks"**) row beside **Reminders** with a subtle active-count subtitle (`3 active`) and `<NewBadge featureId="scheduled_tasks" />`.
2. **Chat-Native Creation (Agent Tool):** Register `createScheduledJob`, `listScheduledJobs`, and `toggleScheduledJob` in `apps/api/src/modules/agent/tools/jobs.tools.ts` (under the `jobs` tool group). Users can simply say in chat:
   > *"`@planner` every weekday at 8am, review my overdue reminders and send me a morning briefing."*
   The agent renders a structured confirmation card in `ChatToolPart` showing the parsed schedule, timezone, next run time, and a **Pause / Edit** link.

### 7.2 Automations Hub Screen (`apps/mobile/src/app/automations/index.tsx`)
- Renders `<AppBackgroundSurface />` (per Mobile Full-Screen Background Invariant).
- **Top Segmented Control (`SegmentedControl`):** `Active` | `Paused` | `History`.
- **Template Carousel (Empty / Top Strip):** Horizontal cards for the 5 starter templates above.
- **Job Card (`Card`):**
  - Left: Linked Agent Persona icon + accent tint (`@planner`, `@researcher`, etc.).
  - Center: Job title, human-readable schedule (`Weekdays · 7:30 AM WAT`), and muted last-run status (`Last run 2h ago · Created note`).
  - Right: `AppSwitch` (real persistent toggle calling `PATCH /api/v1/jobs/:id`) + overflow `OptionSheet` (`Run Now`, `View History`, `Edit`, `Delete`).
  - **Failure Banner:** If `status === 'failed_paused'`, show a subtle muted warning line with a 1-tap **"Inspect & Resume"** action.

### 7.3 Visual Schedule Builder Sheet (`ScheduleBuilderSheet`)
Never force raw cron syntax on normal users:
- **Frequency Picker (`SegmentedControl`):** `Once` | `Daily` | `Weekly` | `Monthly` | `Custom`.
- **Day-of-Week Pills** (`M T W T F S S`) + native time picker + auto-detected device IANA timezone (`Intl.DateTimeFormat().resolvedOptions().timeZone`) with manual override.
- **Next 3 Runs Preview:** Live computed timestamps (e.g., `Mon Dec 28, 7:30 AM · Tue Dec 29, 7:30 AM · Wed Dec 30, 7:30 AM`) using a shared cron-preview helper in `@repo/utils`.
- **Advanced Toggle:** Optional raw cron expression input for power users.
- **Agent & Delivery Section:** Agent picker (reuses `AgentSelectorTrigger` from Agent Orchestra), prompt editor, and delivery checkboxes (`Create Note` + folder picker, `Push Notification`, `Chat Thread`).

### 7.4 Run History & Output Deep-Linking (`JobRunHistorySheet`)
- Chronological list of `JobRun` records showing status dot (`Succeeded` / `Running` / `Failed`), relative timestamp, duration (`4.2s`), and truncated `outputSummary`.
- Tapping a succeeded run navigates directly to the created/updated note (`router.push('/notes/' + noteId)`) or chat conversation (`router.push('/agent?conversationId=' + conversationId)`).
- Tapping a failed run reveals the sanitized error message and a **"Retry Now"** button.

---

## 8. Phased Implementation Roadmap

| Phase | Scope | Exit Criteria |
| --- | --- | --- |
| **Phase 1: Foundation & QStash** | Prisma models (`ScheduledJob`, `JobRun`), `@repo/types/jobs`, `JobsModule` CRUD + signed `/jobs/execute` endpoint, QStash integration, idempotency + circuit breaker, unit & E2E tests. | Scheduled job fires on QStash, creates a note, delivers Expo Push, and logs `JobRun` with 0 duplicates on retry. |
| **Phase 2: Mobile & Desktop UI + Chat Tool** | Automations hub, `ScheduleBuilderSheet`, `JobRunHistorySheet`, `jobs.tools.ts` for chat-native creation, Ably live run status updates. | User creates job via UI or chat, triggers "Run Now", sees live status, and taps notification into generated note. |
| **Phase 3: Trigger.dev v4 Durable Workers** | Offload long-running multi-step AI & Composio jobs to Trigger.dev v4 workers; add event-driven triggers (`note.created`, `reminder.completed`) and optional Resend email digests. | 60s+ multi-agent web research job completes reliably with step traces and zero Vercel timeout errors. |

---

## 9. References & External Resources

- [Trigger.dev v4 Documentation — Scheduled Tasks & AI Agents](https://trigger.dev/docs)
- [Upstash QStash Documentation — Schedules & Signature Verification](https://upstash.com/docs/qstash/overall/getstarted)
- [Inngest Documentation — Durable Functions on Vercel](https://www.inngest.com/docs)
- [Vercel Cron Jobs Limits & Pricing](https://vercel.com/docs/cron-jobs)
- [Expo Push Notifications Server SDK](https://docs.expo.dev/push-notifications/sending-notifications/)
- Internal: [`docs/features/agent-orchestra.md`](./agent-orchestra.md), [`apps/api/src/modules/notifications/push-notification.service.ts`](../../apps/api/src/modules/notifications/push-notification.service.ts), [`apps/api/src/modules/reminders/reminders.service.ts`](../../apps/api/src/modules/reminders/reminders.service.ts)
