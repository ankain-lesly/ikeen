# Sync Audit Logging via Existing AuditLog Table

> **Status**: Planning — Unified Across Web, Agent, MPC, Sync Push  
> **Scope**: `apps/api/src/modules/audit/` + `apps/api/src/modules/sync/` + `apps/web/` + `packages/types` — **Zero schema changes**. Reuse existing `AuditLog` model + `AuditService` to capture mutations from all sources (sync push, agent tool calls, MCP requests, web API) into a single per-note timeline.

---

## Context

User wants a **unified change history** across **all mutation sources**:
1. **Sync push** — Mobile/desktop LWW mutations
2. **Agent tool calls** — NestJS agent-initiated updates
3. **MCP requests** — Remote service mutations
4. **Web API** — Direct REST/PATCH calls

All funneled into **one `audit_logs` table** with a **consistent `changes` JSON structure** and **`source` metadata**, so clients can fetch a single chronological timeline per note regardless of origin.

**Constraint**: `note.content` is **not legacy** — active markdown content on `Note`. Block content lives in `NoteBlock[]`. Both must be tracked.

**Key Design Goal**: Reuse the existing `AuditService.trackChanges()` helper and `AuditLog` model — no new tables, no migrations.

---

## Unified `changes` Payload Structure

Every mutation source must produce `changes` in this exact shape:

```typescript
interface UnifiedChange {
  // Field-level diff (old vs new)
  title?: { old: string | null; new: string | null };
  content?: { old: string | null; new: string | null };  // note.markdown content
  isPinned?: { old: boolean; new: boolean };
  isArchived?: { old: boolean; new: boolean };
  folderId?: { old: string | null; new: string | null };
  tags?: { old: string[]; new: string[] };
  summary?: { old: string | null; new: string | null };

  // Block-level (only if note uses structured blocks)
  blocks?: {
    old: BlockSnapshot[];
    new: BlockSnapshot[];
  };
}

interface BlockSnapshot {
  id: string;
  type: BlockType; // 'text' | 'list' | 'media'
  position: number;
  content: Json; // block-specific payload
  version: number;
}
```

All four sources must conform to this shape before passing to `auditService.log()`.

---

## Mutation Sources & Handler Pattern

### 1. Sync Push (already implemented, needs `changes` alignment)

```typescript
// In NotesService.upsertWithLww / upsertBlockWithLww / upsertReminderWithLww
const oldState = fetchFromDBbeforeMutation;
const newState = mutationPayload;

const changes = this.auditService.trackChanges(oldState, newState, [
  'title', 'content', 'isPinned', 'isArchived', 'folderId', 'tags', 'summary',
]);

await this.auditService.log({
  userId,
  action: 'sync.note.updated',
  resourceType: 'note',
  resourceId: noteId,
  changes,  // conforms to UnifiedChange shape
  metadata: {
    source: 'sync',
    mutationId,
    version: nextVersion,
    deviceId,
  },
  isSystem: true,
});
```

### 2. Agent Tool Calls

Agent tools (`notes-tool.service.ts`, `folders-tool.service.ts`, `reminders-tool.service.ts`) wrap their DB mutations and log via a shared helper:

```typescript
// In each tool service, after successful DB mutation:
const changes = this.auditService.trackChanges(
  oldStateFromDB,
  updatedPayload,
  ['title', 'content', 'isPinned', 'isArchived', 'folderId', 'tags', 'summary']
);

await this.auditService.log({
  userId,
  action: 'agent.note.updated',
  resourceType: 'note',
  resourceId: noteId,
  changes,
  metadata: {
    source: 'agent',
    tool: 'notes-tool',
    operation: 'upsert',
    agentSessionId,
  },
  isSystem: false, // agent-driven, not system-originated
});
```

### 3. MCP Requests

MCP server endpoints (`ikeen-mcp-server.ts`) that mutate notes/folders/reminders must:

1. Fetch pre-mutation state from DB
2. Apply the mutation
3. Compute `changes` using `auditService.trackChanges()`
4. Log via `auditService.log()` with `source: 'mcp'`

```typescript
// In MCP handler
const [before] = await db
  .selectFrom('notes')
  .where('id', '=', noteId)
  .selectAll()
  .execute();

await db
  .update('notes')
  .set({ title: newTitle, content: newContent, version: nextVersion })
  .where('id', '=', noteId)
  .execute();

const changes = this.auditService.trackChanges(before, { title: newTitle, content: newContent });

await this.auditService.log({
  userId,
  action: 'mcp.note.updated',
  resourceType: 'note',
  resourceId: noteId,
  changes,
  metadata: {
    source: 'mcp',
    conversationId,
    mcpMethod,
  },
  isSystem: false,
});
```

### 4. Web API (REST/PATCH `/notes/:id`)

Web controllers should follow the same pattern:

```typescript
// In notes controller PATCH handler
const [before] = await prisma.note.findFirst({
  where: { id: noteId },
  select: { title: true, content: true, isPinned: true, isArchived: true, folderId: true, tags: true, summary: true, version: true },
});

await prisma.note.update({
  where: { id: noteId },
  data: { title: dto.title, content: dto.content, isPinned: dto.isPinned, isArchived: dto.isArchived, folderId: dto.folderId, tags: dto.tags, summary: dto.summary, version: nextVersion },
});

const changes = this.auditService.trackChanges(before, dto);

await this.auditService.log({
  userId, // from auth
  action: 'web.note.updated',
  resourceType: 'note',
  resourceId: noteId,
  changes,
  metadata: {
    source: 'web',
    httpMethod: 'PATCH',
    endpoint: '/notes/[id]',
  },
  isSystem: false,
});
```

---

## Client Query Pattern (Unified)

**Endpoint**: `GET /audit-logs?resourceType=note&resourceId=<noteId>&limit=50&source=<optional>`

**Query Parameters**:
- `resourceType=note|note_block|reminder` (required)
- `resourceId=<id>` (required)
- `source=<sync|agent|mcp|web>` (optional — filter by origin)
- `limit=50` (optional)
- `search=<term>` — searches `action`, `changes.title`, `changes.content` (via PostgreSQL `ILIKE`)

**Response Shape** (identical to existing, just wider `source` values):

```json
{
  "data": [
    {
      "id": "clx...",
      "action": "sync.note.updated",
      "severity": "INFO",
      "resourceType": "note",
      "resourceId": "note-uuid",
      "changes": {
        "title": { "old": "Draft", "new": "Final Plan" },
        "content": { "old": "# Draft\n...", "new": "# Final Plan\n..." }
      },
      "metadata": {
        "mutationId": "mob-notes:update:...",
        "version": 7,
        "source": "sync",  // <-- sync|agent|mcp|web
        "deviceId": "device-uuid",
        "agentSessionId": "...",
        "conversationId": "...",
        "httpMethod": "PATCH",
        "endpoint": "/notes/[id]"
      },
      "createdAt": "2026-11-30T14:22:00Z"
    }
  ],
  "meta": { "total": 23, "page": 1, "limit": 50, "totalPages": 1 }
}
```

**Frontend Usage**:
1. Fetch logs filtered by `resourceId` — shows timeline from **all sources** interleaved by `createdAt`
2. User can select an entry → view `changes` diff
3. Revert = manual re-apply of `old` values (documented limitation)

---

## Implementation Checklist

| # | Task | Owner | Status |
|---|------|-------|--------|
| 1 | Ensure `AuditService.trackChanges()` accepts unified field list `['title','content',...]` | API team | ✅ Already exists |
| 2 | Update `NotesService.upsertWithLww` to call `auditService.log()` with `source: 'sync'` | API | In progress (sync overhaul) |
| 3 | Update `NotesService.upsertBlockWithLww` to log block changes | API | In progress |
| 4 | Update `NotesService.upsertReminderWithLww` to log reminder changes | API | In progress |
| 5 | Add `auditService.log()` calls to `FoldersService.upsertWithLww` | API | Pending |
| 6 | Create `auditService.log()` wrapper in each agent tool service | Agent team | Planned |
| 7 | Add `auditService.log()` calls to MCP server handlers | MCP team | Planned |
| 8 | Add `auditService.log()` calls to Web API controllers | Web team | Planned |
| 9 | Verify `GET /audit-logs` filtering by `source` works | QA | Planned |
| 10 | Typecheck: `bun run check-types` across all workspaces | CI | Planned |
| 11 | Lint: `bun run lint` across all workspaces | CI | Planned |

---

## Risks & Mitigations

| Risk | Mitigation |
|------|------------|
| Inconsistent `changes` shape across sources | Enforce `UnifiedChange` TypeScript interface; CI lint rule to reject non-conformant logs |
| `changes` JSON too large (full block content) | `trackChanges()` only diffs specified fields; block `content` is snapshotted at version time, not re-diffed each mutation |
| High write volume on `audit_logs` | `AuditService.log()` is fire-and-forget (non-blocking); indexes on `userId, createdAt` and `resourceType, resourceId`; retention policy can purge >90 days if needed |
| Frontend cannot revert "automatically" | Document: this is a **change reference**, not a version table. Revert requires manual re-apply of old values. |

---

## Out of Scope

- ❌ New tables (`NoteVersion`, `NoteSnapshot`, `AgentLog`, `MCPLog`)
- ❌ Schema migrations
- ❌ Automated revert endpoint (client-driven manual revert only)
- ❌ Real-time WebSocket audit subscriptions (polling via `GET /audit-logs` is sufficient)
- ❌ Per-field ACL on who can log changes (all trusted internal sources)

---

## Verification Plan

1. **Typecheck**: `bun run check-types` — verify `UnifiedChange` interface implemented everywhere
2. **Lint**: `bun run lint` — no `auditService.log()` calls with non-conformant `changes`
3. **Unit Tests**: Add assertions in `notes.service.spec.ts`, `folders.service.spec.ts`, `sync.service.spec.ts` that `changes` matches `UnifiedChange` shape
4. **Manual E2E**:
   - Create note via sync push → verify log entry with `source: 'sync'`
   - Update note via web API → verify log entry with `source: 'web'`
   - Run agent tool → verify log entry with `source: 'agent'`
   - Send MCP request → verify log entry with `source: 'mcp'`
   - Query `GET /audit-logs?resourceId=<noteId>` — see all 4 sources interleaved
   - Verify `changes` title/content diffs are correct for each source