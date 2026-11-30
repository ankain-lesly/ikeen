import { log } from '@repo/utils';
import { SYNC_CONSTANTS } from '@repo/utils/constants';

type SyncTriggerListener = () => void;

let syncListener: SyncTriggerListener | null = null;
let debounceTimer: ReturnType<typeof setTimeout> | null = null;

/**
 * Registers the sync handler callback (called by SyncManager on initialization).
 */
export function registerSyncTrigger(fn: SyncTriggerListener): () => void {
  syncListener = fn;
  return () => {
    if (syncListener === fn) {
      syncListener = null;
    }
  };
}

/**
 * Dispatches a debounced request to trigger an incremental sync cycle.
 * Debounces calls by SYNC_CONSTANTS.PUSH_DEBOUNCE_MS (1500ms) to prevent push storms
 * during rapid local keystrokes or batched mutations.
 */
export function triggerSync(): void {
  if (!syncListener) return;

  if (debounceTimer !== null) {
    clearTimeout(debounceTimer);
  }

  debounceTimer = setTimeout(() => {
    debounceTimer = null;
    if (syncListener) {
      try {
        log('[Sync:Trigger]', 'Triggering debounced sync cycle via reactive event listener.');
        syncListener();
      } catch (err: unknown) {
        const message = err instanceof Error ? err.message : String(err);
        log('[Sync:Trigger:Error]', message);
        console.warn('[SyncEvents] Failed to trigger sync:', message);
      }
    }
  }, SYNC_CONSTANTS.PUSH_DEBOUNCE_MS);
}

/**
 * Flushes any pending debounced sync trigger immediately.
 * Called when app transitions to background or network reconnects.
 */
export function flushPendingSyncTrigger(): void {
  if (debounceTimer !== null) {
    clearTimeout(debounceTimer);
    debounceTimer = null;
    if (syncListener) {
      try {
        log('[Sync:Trigger:Flush]', 'Flushing pending sync trigger immediately.');
        syncListener();
      } catch (err: unknown) {
        const message = err instanceof Error ? err.message : String(err);
        log('[Sync:Trigger:FlushError]', message);
        console.warn('[SyncEvents] Failed to flush sync trigger:', message);
      }
    }
  }
}

/**
 * Cancels any pending debounced sync trigger without executing it.
 * Called on user logout to prevent unauthenticated sync calls.
 */
export function cancelPendingSyncTrigger(): void {
  if (debounceTimer !== null) {
    clearTimeout(debounceTimer);
    debounceTimer = null;
    log('[Sync:Trigger:Cancel]', 'Cancelled pending debounced sync trigger.');
  }
}
