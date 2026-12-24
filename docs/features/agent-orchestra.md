# iKeen Agent Orchestra — Persona Agents, Training & Chat UX Specification

> **Status:** Production-Ready Feature Architecture & UX Specification
> **Scope:** `packages/types`, `apps/api` (`src/modules/agent/`), `apps/mobile` (`src/app/agent/`, `src/components/chat/`), `apps/desktop`
> **Stack Alignment:** NestJS 12, Vercel AI SDK v7 (`ai@^7.0.107`, `@ai-sdk/react@^4.0.110`), OpenRouter / OpenAI (`AgentProviderService`), Composio (`@composio/vercel`), Prisma 7, Drizzle (`apps/mobile`), Zustand, Ably Realtime

---

## 1. Executive Summary & Vision

Today, iKeen ships a single generalist assistant (`ikeen-agent`) defined by a static prompt (`apps/api/src/modules/agent/prompts/ikeen.prompt.ts`) and a flat tool registry (`createIkeenTools()`). While effective for general brainstorming, users working across distinct domains (research, software engineering, editorial writing, executive planning, studying) need **specialized agents** with focused personas, domain knowledge, scoped tools, and isolated or shared memories.

**Agent Orchestra** transforms iKeen Chat from a single-assistant screen into a **multi-persona agent workspace**:
1. **User-Created Persona Agents:** Users create, customize, and "train" specialized agents with distinct handles (`@researcher`, `@editor`, `@planner`, `@fitness-coach`), instructions, tone, model preferences, scoped workspace folders/notes, few-shot behavioral examples, and least-privilege tool permissions.
2. **Seamless In-Chat Invocation & Switching:**
   - **Header Agent Dropdown:** Sticky conversation-level agent switcher in the chat header (`apps/mobile/src/app/agent/index.tsx`).
   - **Inline `@` Mention Autocomplete:** Type `@` inside `ChatInputBar` to invoke or hand off to any agent mid-conversation without leaving the thread.
3. **Orchestrated Multi-Agent Workflows:** Support both single-agent turns and supervised multi-agent handoffs (e.g., `@researcher` gathers sources → `@editor` drafts a polished note → `@planner` schedules follow-up reminders).

---

## 2. Architecture & Data Flow

```mermaid
flowchart TB
  subgraph Client["Mobile / Desktop Chat UI"]
    Header["Header Agent Dropdown<br/>(Sticky Active Agent)"]
    Input["ChatInputBar<br/>(@handle Autocomplete + Context Chips)"]
    Stream["useChat (AI SDK v7 + expo/fetch)<br/>Message Attribution + Tool Cards"]
  end

  subgraph API["NestJS Agent Module (apps/api)"]
    Ctrl["AgentController<br/>POST /agent/chat + /agents CRUD"]
    Router["OrchestraRouterService<br/>(Header Agent vs @mention vs Auto-Route)"]
    Compiler["PersonaPromptCompiler<br/>(Identity + Rules + Examples + Scoped Context + Guardrails)"]
    ToolFilter["ScopedToolRegistry<br/>(Least-Privilege Tool Subset + Composio Apps)"]
    Loop["AgentService<br/>(AI SDK streamText + maxSteps Budget)"]
    Persist["ChatPersistenceService<br/>(Conversations, Messages, Persona Memories)"]
  end

  subgraph Data["Persistence & Providers"]
    PG[("PostgreSQL / Prisma 7<br/>AgentProfile, AgentExample,<br/>ChatConversation, ChatMessage, ChatMemory")]
    LLM["AgentProviderService<br/>(OpenRouter / OpenAI)"]
    Tools["Workspace Services<br/>(Notes, Folders, Reminders, Web, Image, Composio)"]
  end

  Header --> Input
  Input -->|"conversationId, agentId, mentions[], messages"| Ctrl
  Ctrl --> Router --> Compiler
  Router --> ToolFilter
  Compiler --> Loop
  ToolFilter --> Loop
  Loop <--> LLM
  Loop <--> Tools
  Loop --> Persist --> PG
  Loop -->|"SSE UI Stream + X-Agent-* Headers"| Stream
```

### 2.1 How Persona "Training" Works (Production Grounding Pipeline)

Rather than expensive, slow, and hard-to-update model weight fine-tuning, iKeen trains each persona agent through a **5-layer deterministic grounding pipeline** that updates instantaneously whenever the user edits the agent:

| Layer | Mechanism | What It Controls |
| --- | --- | --- |
| **1. Structured Persona Instructions** | `PersonaPromptCompiler` merges user-authored role, persona traits, output format, and domain rules into `prompts/segments.ts`, **always preserving** non-negotiable `PROMPT_SEGMENT_WORKSPACE_AND_GUARDRAILS` and `PROMPT_SEGMENT_BOUNDARIES`. | Voice, reasoning style, domain expertise, and safety guardrails. |
| **2. Workspace Knowledge Binding** | Bind specific `scopedFolderIds` and `scopedNoteIds` (and optional uploaded reference docs). At turn start, inject compact summaries/index of pinned reference notes and bias `searchNotes` to prioritize the agent's bound folders. | Grounding the agent in the user's real notes, style guides, SOPs, and project docs. |
| **3. Few-Shot Behavioral Examples** | `AgentExample` pairs (`userInput` → `idealResponse` / `expectedToolPattern`) compiled into a structured `<examples>` block in the system prompt. | Consistent formatting, conciseness, and reliable tool selection. |
| **4. Least-Privilege Tool & App Scoping** | `allowedToolGroups` (`notes`, `folders`, `reminders`, `memory`, `summary`, `web`, `image`, `composio:<app>`) filters `createIkeenTools()` per turn. | Prevents a writing coach from accidentally deleting reminders or firing external Slack messages. |
| **5. Persona-Scoped Memory (`ChatMemory`)** | Add nullable `agentId` to `ChatMemory` with `memoryScope: 'shared' | 'isolated' | 'hybrid'`. Hybrid (default) reads global user preferences + agent-specific lessons, and writes new domain lessons under `agentId`. | Agent improves over time on its specialty without polluting other agents' contexts. |

> **Security Invariant:** User-authored `systemInstructions` are wrapped inside a clearly delimited `<agent_persona>` section **after** core safety/security boundaries. Tool authorization is enforced in code inside `ScopedToolRegistry` (never by prompt alone), and `maxSteps` is strictly clamped to `[MIN_AGENT_MAX_STEPS, MAX_AGENT_MAX_STEPS]` (`4..16`, from `apps/api/src/modules/agent/agent-config.ts`).

---

## 3. Data Model & Shared Contracts

### 3.1 Prisma Schema Additions (`apps/api/prisma/schema.prisma`)

```prisma
enum AgentMemoryScope {
  shared    // Reads & writes global user memories
  isolated  // Reads & writes only this agent's memories
  hybrid    // Reads global + agent memories; writes to this agent
}

enum AgentToolGroup {
  notes
  folders
  reminders
  memory
  summary
  web
  image
  composio
  jobs      // Integrates with Scheduled Tasks (docs/features/scheduled-tasks-and-jobs.md)
}

model AgentProfile {
  id                 String           @id @default(cuid())
  userId             String           @map("user_id")
  handle             String           @db.VarChar(40) // unique per user, e.g. "researcher"
  name               String           @db.VarChar(80)
  description        String           @db.VarChar(240)
  avatarIcon         String           @default("sparkles") @map("avatar_icon") @db.VarChar(60)
  accentColor        String           @default("#6366f1") @map("accent_color") @db.VarChar(20)
  systemInstructions String           @map("system_instructions") @db.Text
  tone               String?          @db.VarChar(60) // e.g. "concise", "socratic", "executive"
  modelId            String?          @map("model_id") @db.VarChar(120) // null = default EnvService model
  temperature        Float?           // optional 0.0 - 1.0 override
  maxSteps           Int              @default(10) @map("max_steps")
  allowedToolGroups  AgentToolGroup[] @map("allowed_tool_groups")
  composioApps       String[]         @default([]) @map("composio_apps")
  scopedFolderIds    String[]         @default([]) @map("scoped_folder_ids")
  scopedNoteIds      String[]         @default([]) @map("scoped_note_ids")
  starterPrompts     String[]         @default([]) @map("starter_prompts")
  memoryScope        AgentMemoryScope @default(hybrid) @map("memory_scope")
  isPreset           Boolean          @default(false) @map("is_preset")
  isDefault          Boolean          @default(false) @map("is_default")
  isArchived         Boolean          @default(false) @map("is_archived")
  createdAt          DateTime         @default(now()) @map("created_at")
  updatedAt          DateTime         @updatedAt @map("updated_at")

  user          User               @relation(fields: [userId], references: [id], onDelete: Cascade)
  examples      AgentExample[]
  conversations ChatConversation[]
  messages      ChatMessage[]
  memories      ChatMemory[]

  @@unique([userId, handle])
  @@index([userId, isArchived])
  @@map("agent_profiles")
}

model AgentExample {
  id                String       @id @default(cuid())
  agentId           String       @map("agent_id")
  userInput         String       @map("user_input") @db.Text
  assistantResponse String       @map("assistant_response") @db.Text
  sortOrder         Int          @default(0) @map("sort_order")
  createdAt         DateTime     @default(now()) @map("created_at")

  agent AgentProfile @relation(fields: [agentId], references: [id], onDelete: Cascade)

  @@index([agentId, sortOrder])
  @@map("agent_examples")
}
```

**Incremental Columns on Existing Chat Models:**
- `ChatConversation`: add `activeAgentId String? @map("active_agent_id")` (sticky default agent for the thread).
- `ChatMessage`: add `agentId String? @map("agent_id")` and `agentHandle String? @map("agent_handle")` (preserves exact speaker attribution even if an agent is later renamed or archived).
- `ChatMemory`: add `agentId String? @map("agent_id")` (indexed on `[userId, agentId, category]`).

### 3.2 Shared Types (`packages/types/src/agents.ts`)

Export `AGENT_TOOL_GROUPS`, `AGENT_MEMORY_SCOPES`, `AgentProfileSummary`, `AgentProfileDetail`, `CreateAgentPayload`, `UpdateAgentPayload`, and `AgentMentionToken` from `@repo/types/agents` so `apps/api`, `apps/mobile`, and `apps/desktop` share a single source of truth (compatible with our Rspack Vercel bundle).

### 3.3 REST & Streaming API Contract (`apps/api/src/modules/agent/`)

| Endpoint | Method | Description |
| --- | --- | --- |
| `/api/v1/agents` | `GET` | List user's active agents (seeded presets + custom agents), ordered by default → recently used. |
| `/api/v1/agents` | `POST` | Create a new persona agent (validates handle regex `^[a-z0-9][a-z0-9_-]{1,31}$`, tool groups, folder ownership). |
| `/api/v1/agents/:id` | `GET` | Fetch full agent profile including `examples`, bound folders/notes, and memory count. |
| `/api/v1/agents/:id` | `PATCH` | Update persona instructions, tools, knowledge bindings, model, or examples. |
| `/api/v1/agents/:id` | `DELETE` | Archive/delete custom agent (presets can be reset to defaults or hidden, never orphaned in chat history). |
| `/api/v1/agents/:id/duplicate` | `POST` | Clone a preset or existing agent as a starting template. |
| `/api/v1/agents/:id/test` | `POST` | Stateless dry-run prompt preview (no chat persistence, read-only tools) for the Agent Studio sandbox. |
| `/api/v1/agent/chat` | `POST` | Extended `ChatAgentDto`: accepts optional `agentId`, `mentionedHandles?: string[]`, and `contextRefs?: { noteIds?: string[]; folderIds?: string[] }`. Returns `X-Agent-Id` and `X-Agent-Handle` headers alongside `X-Agent-Conversation-Title`. |

---

## 4. Built-In & Custom Persona Agent Examples

Every new workspace is seeded with **6 production-ready preset agents** (customizable or cloneable by the user), plus users can author unlimited custom agents:

| Handle | Name | Persona & Training Focus | Allowed Tools | Memory Scope | Example Invocation |
| --- | --- | --- | --- | --- | --- |
| `@keen` | **iKeen (Default)** | Balanced personal thought partner for capture, brainstorming, and workspace organization. | All workspace tools | `shared` | *"Organize my raw meeting notes from today into action items."* |
| `@researcher` | **Deep Research Analyst** | Methodical analyst that searches the web, cross-checks sources, cites URLs inline, and saves structured briefs as notes. Refuses speculation without citations. | `web`, `notes`, `summary`, `memory` | `hybrid` | *"`@researcher` compare Expo SDK 58 vs 59 SwiftPM migration timelines and save a summary note in Engineering."* |
| `@editor` | **Editorial & Writing Coach** | Sharp copyeditor focused on clarity, voice, and structure. Preserves author intent, flags fluff, and rewrites note blocks cleanly without altering unrelated workspace entities. | `notes`, `summary`, `memory` | `hybrid` | *"`@editor` tighten my Q1 launch blog draft for a technical founder audience."* |
| `@planner` | **Executive Day Planner** | Action-oriented chief of staff. Reviews pending reminders, due dates, and checklists; prioritizes top 3 outcomes; schedules reminders and recurring reviews. | `reminders`, `notes`, `folders`, `jobs`, `memory` | `hybrid` | *"`@planner` triage my overdue reminders and build a realistic plan for tomorrow."* |
| `@coder` | **Technical Architect** | Pragmatic senior staff engineer. Designs schemas, reviews diffs, drafts RFCs/specs, and integrates with GitHub/Linear via Composio. | `notes`, `web`, `composio` (`github`, `linear`), `memory` | `isolated` | *"`@coder` review my API caching spec note and file follow-up tasks."* |
| `@tutor` | **Socratic Study Coach** | Teaches through guided questions, active recall, and spaced-repetition quizzes grounded strictly in the user's bound `Study/` folder notes. Never gives away answers before prompting the learner. | `notes`, `folders`, `reminders`, `memory` | `isolated` | *"`@tutor` quiz me on my Distributed Systems notes from this week."* |

### Example User-Created Custom Agent: `@startup-pm`
- **Handle:** `@startup-pm`
- **Bound Folders:** `Product Specs`, `User Interviews`, `Roadmap 2027`
- **System Instructions:** *"You are my Product Manager for iKeen. Always structure responses with Problem → User Signal → Proposed Scope → Out of Scope → Success Metrics. Challenge speculative features and enforce lean MVP scope."*
- **Few-Shot Example:** User asks *"Should we add a custom theme marketplace?"* → Agent cites recent user interview notes, scores effort vs. retention impact, and proposes a lean preset pack first.
- **Tools Enabled:** `notes`, `folders`, `summary`, `memory` (web & image disabled to stay grounded in internal product notes).

---

## 5. Multi-Agent Orchestration Patterns

### Pattern A: Sticky Header Selection (Single-Persona Thread)
Selecting `@editor` from the chat header updates `ChatConversation.activeAgentId` and sets the default agent for all subsequent turns in that conversation.

### Pattern B: Inline `@handle` Turn Handoff (Multi-Persona Thread)
Typing `@researcher find the latest pricing for Trigger.dev` inside a thread owned by `@planner` routes **only that turn** to `@researcher`, stamps the assistant message with `agentHandle: "researcher"`, and renders `@researcher`'s badge/accent on that message bubble. The sticky conversation agent remains `@planner` unless the user switches via the header dropdown.

### Pattern C: Sequential Multi-Mention & `@orchestrator` Delegation (Phase 2)
When a user writes *"`@researcher` gather pricing for X, then `@editor` turn it into a 1-page brief"*, or invokes `@orchestrator`:
- The backend runs a bounded supervisor loop using AI SDK v7 sub-agent tool calls (`delegateToAgent({ handle, task, context })`).
- Each sub-agent runs with its own compiled prompt, scoped tools, and a sub-budget (e.g., max 4 steps per sub-agent; total run capped to fit serverless execution budgets or offloaded to a Scheduled/Background Job for long research).
- Tool-call cards in `ChatToolPart` display live handoff progress: `Delegated to @researcher → Completed (3 sources) → Delegated to @editor`.

---

## 6. UI/UX Architecture & Improvements

All UI designs strictly follow `AGENTS.md` Section 10: reuse existing primitives (`OptionSheet`, `Card`, `ThemedText`, `AppSwitch`, `SegmentedControl`, `NewBadge`, `useFeatureSheet`, `AppBackgroundSurface`) and avoid chrome clutter or fake status pills.

### 6.1 Custom Chat Header Agent Dropdown (`apps/mobile/src/app/agent/index.tsx`)

Currently, the chat header shows:
`[DrawerLeft + "Chats"]  [session.title]  [Info] [New Chat]`

**Upgraded Header Layout:**
```text
┌──────────────────────────────────────────────────────────┐
│ [≡]   [ ✦ @researcher ▾ ]                    [ⓘ]   [+]   │
│        "Q1 Architecture Notes" (subtle muted 11px line)  │
└──────────────────────────────────────────────────────────┘
```

- **Trigger Component (`AgentSelectorTrigger`):** Centered compact pill button with the active agent's Lucide icon + accent tint + name (`iKeen`, `Researcher`, etc.) + subtle `ChevronDown`. Tapping triggers `Haptics.impactAsync(Light)` and opens the **Agent Selector Dropdown**.
- **Dropdown Presentation:**
  - **Mobile:** Native `OptionSheet` (bottom sheet) or anchored translucent popover (`expo-glass-effect` on iOS 26/27+, crisp elevated `Card` on Android) with:
    1. Search bar (shown when user has >5 agents).
    2. Agent list rows: colored icon avatar, **Name** + muted `@handle`, 1-line role description, active checkmark, and compact tool-count/model subtitle.
    3. Sticky footer actions: **"+ Create New Agent"** and **"Manage Agents"** (opens Agent Studio).
  - **Desktop (`apps/desktop`):** Anchored Radix/shadcn Popover directly under the header pill with keyboard navigation (`↑/↓/Enter`) and `Cmd+Shift+A` shortcut.

### 6.2 Inline `@` Mention Autocomplete (`apps/mobile/src/components/chat/chat-input-bar.tsx`)

- **Detection Logic:** Track cursor selection (`onSelectionChange`) and text (`onChangeText`). When the token immediately preceding the cursor matches `(?:^|\s)@([a-z0-9_-]*)$`, open the **Mention Tray** directly above `ChatInputBar` (animated smoothly with `KeyboardGradualAnimation`).
- **Mention Tray UI:**
  - Floating rounded surface (`maxHeight: 220`, `FlatList` with `keyboardShouldPersistTaps="always"`).
  - Filters agents in real time by `handle` and `name`.
  - Each row shows: `[Agent Icon] Name  @handle` + muted 1-line specialty.
  - Selecting a row inserts `@handle ` (with light haptic), highlights the active mention as a removable colored chip above the text input (or styled inline span), and sends `mentionedHandles: ["researcher"]` in the chat payload.
- **Clear Visual Feedback:** When an inline `@handle` overrides the header's sticky agent for the next message, show a subtle 1-line banner on the top edge of the input box: `Replying as @researcher for this message  [×]`.

### 6.3 Agent Studio (Create / Edit / Train Flow)

Accessible from the Agent Dropdown ("+ Create New Agent") and the left Agent Drawer (`agent-drawer-content.tsx`):
- **Step/Tab 1 — Identity:** Name, `@handle` (auto-slugified with uniqueness check), icon picker (curated Lucide set), accent color (`FOLDER_PRESET_COLORS`), 1-line description.
- **Step/Tab 2 — Persona & Training:**
  - Role & Instructions editor (with "Enhance with AI" helper button that expands a 1-sentence goal into structured instructions).
  - Tone segmented selector (`Concise`, `Balanced`, `Detailed`, `Socratic`).
  - Few-Shot Examples list (add up to 5 "When I ask… / Respond like…" cards).
- **Step/Tab 3 — Knowledge & Tools:**
  - Bind Folders / Reference Notes picker (reuses existing folder/note query hooks).
  - Tool capability switches (`AppSwitch`): Notes, Folders, Reminders, Web Research, Image Generation, Scheduled Tasks, Connected Apps (Composio).
  - Memory Scope (`SegmentedControl`: `Hybrid` / `Shared` / `Isolated`) + Model selector (Default, Fast, Reasoning).
- **Live Test Sandbox:** Bottom CTA **"Test Agent"** opens a mini preview sheet calling `POST /api/v1/agents/:id/test` so users validate persona behavior before saving.

### 6.4 Additional High-Impact Chat UI/UX Improvements

Based on our audit of `apps/mobile/src/components/chat/` and `apps/mobile/src/app/agent/index.tsx`:

1. **Multi-Agent Message Attribution (`ChatMessageList`):** When a conversation involves >1 agent, display a compact attribution header (`[Icon] Researcher · @researcher`) above each assistant message so users can scan who said what.
2. **Revive & Ship the Context Attachment Row (`chat-input-bar.tsx`):** `chat-input-bar.tsx` already has commented-out scaffolding for context pills and a `+` attach button! Wire this cleanly to attach a specific Note, Folder, or Image directly to a message (`contextRefs`), displayed as dismissible chips above the text input.
3. **Persona-Aware Empty State (`ChatEmptyState`):** Dynamically render the active agent's icon, role summary, and 3 clickable `starterPrompts` pills when starting a fresh chat or switching agents in an empty thread.
4. **Collapsible Tool & Delegation Step Cards (`ChatToolPart`):** Group multi-step tool invocations into a clean collapsible summary pill (`Searched 2 notes & created reminder ▾`) instead of stacking verbose raw tool boxes, keeping the conversation scannable.
5. **Contextual "Ask Agent" Handoff from NoteEditor:** Add an action in `NoteEditor`'s overflow `OptionSheet`: **"Ask an Agent about this note"** → opens `/agent` pre-attached with the note ID and lets the user pick `@editor`, `@researcher`, or `@planner`.
6. **Voice Input (`expo-audio`):** Add a single mic button beside the send button in `ChatInputBar` for quick voice-to-text capture (especially valuable on mobile with `@planner`).
7. **Feature Discovery Integration:** Register `'agent_orchestra'` in `packages/types/src/settings.ts` (`NewFeatureId`), attach `<NewBadge featureId="agent_orchestra" compact />` to the header agent dropdown trigger, and add a 3-row guide in `apps/mobile/src/lib/settings/feature-guides.ts`.

---

## 7. Phased Rollout Plan

| Phase | Deliverables | Validation Gate |
| --- | --- | --- |
| **Phase 1: Core Persona Engine** | Prisma migration (`AgentProfile`, `AgentExample`, chat FKs), `@repo/types/agents`, `/agents` CRUD API, `PersonaPromptCompiler`, `ScopedToolRegistry`, 6 seeded presets. | Unit specs for prompt compilation, tool scoping, handle validation; API build & tests pass. |
| **Phase 2: Chat Header Dropdown & `@` Mentions** | `AgentSelectorTrigger` + `OptionSheet` dropdown, `@` autocomplete tray in `ChatInputBar`, message attribution in `ChatMessageList`, persona-aware `ChatEmptyState`. | Mobile & Desktop typechecks, builds, and real-device keyboard/gesture QA. |
| **Phase 3: Agent Studio & Context Chips** | Full Create/Edit/Test Agent Studio, folder/note knowledge binding, few-shot example editor, `NoteEditor` handoff. | E2E test: create custom agent → `@mention` in chat → verify tool restriction & isolated memory. |
| **Phase 4: Multi-Agent Delegation** | `@orchestrator` supervisor tool-calling + multi-mention sequential handoff + link to Scheduled Tasks. | Latency, token-cap, and Vercel timeout stress tests. |

---

## 8. References & Resources

- [Vercel AI SDK v7 — Agents & Tool Calling](https://ai-sdk.dev/docs/agents/overview)
- [OpenRouter Model Routing & Provider Docs](https://openrouter.ai/docs)
- [Composio Vercel AI SDK Integration](https://docs.composio.dev/frameworks/vercel)
- Internal: [`apps/api/src/modules/agent/agent.service.ts`](../../apps/api/src/modules/agent/agent.service.ts), [`apps/api/src/modules/agent/prompts/ikeen.prompt.ts`](../../apps/api/src/modules/agent/prompts/ikeen.prompt.ts), [`apps/mobile/src/app/agent/index.tsx`](../../apps/mobile/src/app/agent/index.tsx), [`apps/mobile/src/components/chat/chat-input-bar.tsx`](../../apps/mobile/src/components/chat/chat-input-bar.tsx)
