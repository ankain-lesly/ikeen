# Sync Conflict Resolution & Retry Strategy

This document records iKeen's finalized offline-first synchronization architecture across `apps/api`, `apps/mobile`, and `apps/desktop`, along with the explicit tradeoffs accepted for single-user personal note-taking.

---

## 1. Conflict Resolution: Block-Level Auto-Merge + LWW

### Different Blocks on the Same Note (Auto-Merge)
Because structured note content is stored as independent rows in `note_blocks` (`text`, `list`, `media`), edits made offline on two different devices to **different blocks** of the same note automatically merge on sync with zero data loss.

### Same Entity / Same Block Edited Simultaneously Offline (Last-Write-Wins)
When two offline devices modify the exact same `note` metadata (e.g., `title`) or the exact same `note_block` row before syncing:
- The backend (`evaluateLww` in `apps/api/src/modules/sync/sync-lww.util.ts`) resolves conflicts using **Last-Write-Wins (LWW)** on `updatedAt`, clamping future client timestamps to server `now` to prevent clock-skew lockouts.
- Pull deltas apply a 5-second overlap window (`SYNC_CONSTANTS.PULL_OVERLAP_MS`) to catch minor timestamp jitter across devices.
- **Verified**: Covered by the 540-mutation, 3-device LWW convergence stress test (`apps/api/src/modules/sync/sync-stress.spec.ts`) with `±30s` simulated clock skew.

### Why Conflict Copies Are Not Implemented Today
- **Target use case**: Single-user personal notes (typically active on one device at a time).
- **Tradeoff**: If the exact same paragraph is edited offline on two devices simultaneously, the older edit is overwritten without spawning a duplicate `"<Title> (Conflict Copy)"` note.
- **Revisit criteria**: Introduce base-`version` conflict-copy creation or a dedicated server `syncedAt` watermark if collaborative multi-user editing or heavy simultaneous offline editing becomes a primary workflow.

---

## 2. Push Retry Strategy: Clean Exit Without Backoff Timers

- On any sync push or pull failure (offline, transient 5xx, timeout), `markOutboxFailed` resets in-flight batch items straight back to `'pending'` with `lastError` recorded — **zero `retryCount` lockouts, zero `'failed'` outbox traps, and zero `setTimeout` exponential backoff timers**.
- The sync cycle exits cleanly (`status = 'idle'`) and retries automatically on the next natural lifecycle trigger:
  1. App foregrounding / window focus
  2. Network reconnection
  3. Ably Realtime invalidation ping
  4. Next local edit / manual sync

### Tradeoffs
- **Pros**: Zero background timer/battery churn on mobile, zero permanently stuck `'failed'` outbox rows requiring manual user intervention, simpler state machine.
- **Cons**: Offline mutations wait for the next lifecycle/edit trigger rather than auto-retrying after a brief transient blip; a permanently malformed payload stays `'pending'` until resolved or cleared via the Outbox Ledger.
