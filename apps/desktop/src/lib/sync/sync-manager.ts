import { db } from '@/db/client';
import { syncMetadata } from '@/db/schema';
import { eq } from 'drizzle-orm';
import * as Ably from 'ably';
import type {
  FolderMutationPayload,
  NoteMutationPayload,
  BlockMutationPayload,
  ReminderMutationPayload,
  UserSettings,
  UserSettingsSyncPayload,
} from '@repo/types';
import { SYNC_CONSTANTS } from '@repo/utils/constants';
import {
  getPendingOutbox,
  getOutboxCount,
  markOutboxInFlight,
  markOutboxSuccess,
  markOutboxFailed,
  markOutboxRejectedPermanent,
  resetOutboxInFlightOnStartup,
} from './outbox';
import { upsertFolderFromSync } from '@/lib/queries/folders';
import { upsertNoteFromSync } from '@/lib/queries/notes';
import { upsertBlockFromSync } from '@/lib/queries/note-blocks';
import { upsertReminderFromSync } from '@/lib/queries/reminders';
import { upsertUserSettingsFromSync } from '@/lib/queries/user-settings';
import { syncApi } from './sync-api';
import { useSyncStore } from './use-sync';
import { useAuthStore } from '@/stores/use-auth-store';
import {
  processMediaUploadQueue,
  resetMediaInFlightOnStartup,
} from '@/lib/media/upload-service';

type SyncTriggerCallback = () => void;
const listeners = new Set<SyncTriggerCallback>();

export function onSyncComplete(callback: SyncTriggerCallback): () => void {
  listeners.add(callback);
  return () => {
    listeners.delete(callback);
  };
}

function notifySyncComplete() {
  for (const cb of listeners) {
    try {
      cb();
    } catch (err: unknown) {
      console.error('[SyncManager:ListenerError]', err);
    }
  }
}

class DesktopSyncManager {
  private isSyncing = false;
  private syncQueued = false;
  private isInitialized = false;
  private ablyClient: Ably.Realtime | null = null;
  private ablyChannel: Ably.RealtimeChannel | null = null;
  private lastFocusSyncTime = 0;
  private readonly MIN_FOCUS_SYNC_INTERVAL_MS = 30_000;
  private deviceId: string | null = null;
  private ablyAuthFailures = 0;

  /**
   * Lazily loads or initializes an immutable device UUID stored in sync_metadata.
   */
  private async getDeviceId(): Promise<string> {
    if (this.deviceId) return this.deviceId;
    try {
      const [meta] = await db
        .select()
        .from(syncMetadata)
        .where(eq(syncMetadata.key, 'device_id'))
        .limit(1);

      if (meta?.value) {
        this.deviceId = meta.value;
        return this.deviceId;
      }

      const newId = crypto.randomUUID();
      const now = new Date().toISOString();
      await db
        .insert(syncMetadata)
        .values({
          key: 'device_id',
          value: newId,
          updatedAt: now,
        })
        .onConflictDoUpdate({
          target: syncMetadata.key,
          set: { value: newId, updatedAt: now },
        });

      this.deviceId = newId;
      return newId;
    } catch {
      if (!this.deviceId) {
        this.deviceId = crypto.randomUUID();
      }
      return this.deviceId;
    }
  }

  private async saveLastPulledAt(key: string, timestamp: string): Promise<void> {
    const now = new Date().toISOString();
    await db
      .insert(syncMetadata)
      .values({
        key,
        value: timestamp,
        updatedAt: now,
      })
      .onConflictDoUpdate({
        target: syncMetadata.key,
        set: {
          value: timestamp,
          updatedAt: now,
        },
      });
  }

  init() {
    if (this.isInitialized) return;
    this.isInitialized = true;

    // 1. Startup outbox & media recovery
    void resetOutboxInFlightOnStartup().then(() => {
      void this.updatePendingCount();
    });
    void resetMediaInFlightOnStartup().then(() => {
      void processMediaUploadQueue();
    });

    // Check initial auth state
    if (!syncApi.isAuthenticated()) {
      useSyncStore.getState().setStatus('offline');
    }

    // 2. Window focus listener with 30s throttle
    if (typeof window !== 'undefined') {
      window.addEventListener('focus', () => {
        if (!syncApi.isAuthenticated()) return;
        const now = Date.now();
        if (now - this.lastFocusSyncTime < this.MIN_FOCUS_SYNC_INTERVAL_MS) {
          return;
        }
        this.lastFocusSyncTime = now;
        void this.sync();
        void processMediaUploadQueue();
      });

      // 3. Online/offline listeners
      window.addEventListener('online', () => {
        if (syncApi.isAuthenticated()) {
          useSyncStore.getState().setStatus('idle');
          void this.sync();
          void processMediaUploadQueue();
        } else {
          useSyncStore.getState().setStatus('offline');
        }
      });

      window.addEventListener('offline', () => {
        useSyncStore.getState().setStatus('offline');
      });
    }

    // 4. Observe Auth State Changes for Ably Realtime
    useAuthStore.subscribe((state, prevState) => {
      // Transition: Guest -> Authenticated
      if (state.isAuthenticated && !prevState.isAuthenticated && state.user) {
        this.connectRealtime(state.user.id).catch(() => {});
        void this.sync();
      }

      // Transition: Authenticated -> Logged Out
      if (!state.isAuthenticated && prevState.isAuthenticated) {
        this.disconnectRealtime();
      }
    });

    // Initial check: if already authenticated on startup
    const authState = useAuthStore.getState();
    if (authState.isAuthenticated && authState.user) {
      this.connectRealtime(authState.user.id).catch(() => {});
    }
  }

  /**
   * Connects to Ably Realtime using server token authentication
   */
  async connectRealtime(userId: string) {
    this.disconnectRealtime();

    try {
      const auth = await syncApi.getRealtimeAuth();
      if (!auth.enabled || !auth.tokenRequest) {
        return;
      }

      let cachedToken: Ably.TokenRequest | null =
        (auth.tokenRequest as unknown as Ably.TokenRequest) || null;

      this.ablyClient = new Ably.Realtime({
        authCallback: async (_data, callback) => {
          if (cachedToken) {
            const token = cachedToken;
            cachedToken = null;
            callback(null, token);
            return;
          }
          if (this.ablyAuthFailures >= 3) {
            callback('Ably auth circuit breaker tripped (3 failures)', null);
            return;
          }
          try {
            const freshAuth = await syncApi.getRealtimeAuth();
            this.ablyAuthFailures = 0;
            callback(null, freshAuth.tokenRequest as unknown as Ably.TokenRequest);
          } catch (err: unknown) {
            this.ablyAuthFailures++;
            callback(err instanceof Error ? err.message : String(err), null);
          }
        },
      });

      const deviceId = await this.getDeviceId();
      this.ablyChannel = this.ablyClient.channels.get(`user:${userId}`);
      this.ablyChannel.subscribe('sync:invalidate', (msg) => {
        if (msg.data?.originDeviceId && msg.data.originDeviceId === deviceId) {
          return;
        }
        void this.pull();
      });
    } catch (err: unknown) {
      console.warn('[DesktopSync:RealtimeConnectionFailed]', err);
    }
  }

  /**
   * Disconnects and cleans up Ably Realtime channel
   */
  disconnectRealtime() {
    if (this.ablyChannel) {
      try {
        this.ablyChannel.unsubscribe();
      } catch {
        // ignore
      }
      this.ablyChannel = null;
    }
    if (this.ablyClient) {
      try {
        this.ablyClient.close();
      } catch {
        // ignore
      }
      this.ablyClient = null;
    }
  }

  async updatePendingCount(): Promise<number> {
    const count = await getOutboxCount();
    useSyncStore.getState().setPendingCount(count);
    return count;
  }

  private async getLastPulledAt(): Promise<string | null> {
    const user = useAuthStore.getState().user;
    const metaKey = user ? `last_pulled_at:${user.id}` : 'last_pulled_at';

    let [meta] = await db
      .select({ value: syncMetadata.value })
      .from(syncMetadata)
      .where(eq(syncMetadata.key, metaKey))
      .limit(1);

    if (!meta && metaKey !== 'last_pulled_at') {
      [meta] = await db
        .select({ value: syncMetadata.value })
        .from(syncMetadata)
        .where(eq(syncMetadata.key, 'last_pulled_at'))
        .limit(1);
    }

    return meta?.value ?? null;
  }

  async sync(): Promise<{ success: boolean; error?: string }> {
    if (this.isSyncing) {
      this.syncQueued = true;
      return { success: true };
    }
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      useSyncStore.getState().setStatus('offline');
      return { success: false, error: 'No network connection available' };
    }

    if (!syncApi.isAuthenticated()) {
      useSyncStore.getState().setStatus('offline');
      return {
        success: false,
        error: 'Authentication required. Please sign in to sync with the server.',
      };
    }

    this.isSyncing = true;

    let pushError: Error | null = null;
    let pullError: Error | null = null;
    let pendingCount = 0;
    let needsPull = true;

    try {
      const [outboxCount, lastPulledAt] = await Promise.all([
        getOutboxCount(),
        this.getLastPulledAt(),
      ]);
      pendingCount = outboxCount;
      const status = await syncApi.status(lastPulledAt);

      if (pendingCount === 0 && !status.needsSync) {
        useSyncStore.getState().setLastSyncedAt(status.serverTimestamp);
        useSyncStore.getState().setStatus('idle');
        this.isSyncing = false;
        await this.updatePendingCount();
        if (this.syncQueued) {
          this.syncQueued = false;
          setTimeout(() => {
            void this.sync();
          }, 100);
        }
        return { success: true };
      }

      needsPull = status.needsSync;
    } catch (err: unknown) {
      const statusError = err instanceof Error ? err : new Error(String(err));
      console.error('[DesktopSync:StatusError]', statusError.message);
      this.isSyncing = false;
      await this.updatePendingCount();
      useSyncStore.getState().setStatus('idle');
      useSyncStore.getState().setLastError(statusError.message);
      return { success: false, error: statusError.message };
    }

    useSyncStore.getState().setStatus('syncing');

    if (pendingCount > 0) {
      try {
        await this.push();
      } catch (err: unknown) {
        pushError = err instanceof Error ? err : new Error(String(err));
        console.error('[DesktopSync:PushError]', pushError.message);
      }
    }

    if (needsPull) {
      try {
        await this.pull();
      } catch (err: unknown) {
        pullError = err instanceof Error ? err : new Error(String(err));
        console.error('[DesktopSync:PullError]', pullError.message);
      }
    }

    this.isSyncing = false;
    await this.updatePendingCount();

    if (pushError || pullError) {
      const errorMsg = [pushError?.message, pullError?.message].filter(Boolean).join('; ');
      useSyncStore.getState().setStatus('idle');
      useSyncStore.getState().setLastError(errorMsg);
      return { success: false, error: errorMsg };
    }

    useSyncStore.getState().setStatus('idle');
    notifySyncComplete();

    if (this.syncQueued) {
      this.syncQueued = false;
      setTimeout(() => {
        void this.sync();
      }, 50);
    }

    return { success: true };
  }

  async push(): Promise<void> {
    const deviceId = await this.getDeviceId();

    while (true) {
      const items = await getPendingOutbox(SYNC_CONSTANTS.BATCH_SIZE);
      if (items.length === 0) break;

      const batchIds = items.map((i) => i.id);
      await markOutboxInFlight(batchIds);

      const folderMutations: FolderMutationPayload[] = [];
      const noteMutations: NoteMutationPayload[] = [];
      const blockMutations: BlockMutationPayload[] = [];
      const reminderMutations: ReminderMutationPayload[] = [];
      let userSettingsMutation: UserSettingsSyncPayload | undefined;

      const outboxByMutationId = new Map<string, string>();

      for (const item of items) {
        try {
          const payloadData: Record<string, unknown> = JSON.parse(item.payload || '{}');
          const changes = (payloadData.changes ?? payloadData) as Record<string, any>;
          const version = payloadData.version as number | undefined;
          const updatedAt = (payloadData.updatedAt as string | undefined) || item.updatedAt;

          if (item.entity === 'notes' && typeof changes.tags === 'string') {
            try {
              changes.tags = JSON.parse(changes.tags);
            } catch {
              changes.tags = [];
            }
          }

          if (!item.mutationId) {
            console.warn('[DesktopSync:MissingMutationId]', item.id, item.entity);
            continue;
          }
          const mutationId = item.mutationId;
          outboxByMutationId.set(mutationId, item.id);

          const mutation = {
            id: item.entityId,
            mutationId,
            action: item.action,
            version,
            updatedAt,
            changes,
          };

          if (item.entity === 'folders') folderMutations.push(mutation as FolderMutationPayload);
          else if (item.entity === 'notes') noteMutations.push(mutation as NoteMutationPayload);
          else if (item.entity === 'note_blocks') blockMutations.push(mutation as BlockMutationPayload);
          else if (item.entity === 'reminders') reminderMutations.push(mutation as ReminderMutationPayload);
          else if (item.entity === 'user_settings') {
            userSettingsMutation = {
              mutationId,
              background: (changes as UserSettings).background ?? null,
              updatedAt,
            };
          }
        } catch (err: unknown) {
          console.warn('[DesktopSync:PayloadFormatError]', err);
        }
      }

      try {
        const response = await syncApi.push({
          clientTimestamp: new Date().toISOString(),
          deviceId,
          folders: folderMutations,
          notes: noteMutations,
          note_blocks: blockMutations,
          reminders: reminderMutations,
          ...(userSettingsMutation ? { userSettings: userSettingsMutation } : {}),
        });

        // Resolve applied mutations directly via mutationId
        const successfulOutboxIds: string[] = [];
        for (const mutId of response.appliedMutationIds) {
          const outboxId = outboxByMutationId.get(mutId);
          if (outboxId) {
            successfulOutboxIds.push(outboxId);
          }
        }

        if (successfulOutboxIds.length > 0) {
          await markOutboxSuccess(successfulOutboxIds);
        }

        // Process explicit server rejections
        if (response.rejected && response.rejected.length > 0) {
          const permanentOutboxIds: string[] = [];
          const retryableOutboxIds: string[] = [];

          for (const rej of response.rejected) {
            const outboxId = outboxByMutationId.get(rej.mutationId);
            if (!outboxId) continue;

            if (rej.retryable === false) {
              permanentOutboxIds.push(outboxId);
            } else {
              retryableOutboxIds.push(outboxId);
            }
          }

          if (permanentOutboxIds.length > 0) {
            await markOutboxRejectedPermanent(
              permanentOutboxIds,
              'Server rejected mutation permanently'
            );
          }
          if (retryableOutboxIds.length > 0) {
            await markOutboxFailed(
              retryableOutboxIds,
              'Server rejected mutation (transient)',
              409
            );
          }
        }

        // Catch any outbox item in the batch unconfirmed by response
        const processedOutboxIds = new Set([
          ...successfulOutboxIds,
          ...(response.rejected
            ?.map((r) => outboxByMutationId.get(r.mutationId))
            .filter(Boolean) as string[] ?? []),
        ]);
        const unresolvedIds = batchIds.filter((id) => !processedOutboxIds.has(id));
        if (unresolvedIds.length > 0) {
          await markOutboxFailed(
            unresolvedIds,
            'Mutation unconfirmed by server push response',
            409
          );
        }
      } catch (err: any) {
        const status = err?.status ?? err?.response?.status;
        const message = err?.message || 'Sync push failed';
        await markOutboxFailed(batchIds, message, status);
        throw err;
      }
    }
  }

  async pull(): Promise<void> {
    const user = useAuthStore.getState().user;
    const metaKey = user ? `last_pulled_at:${user.id}` : 'last_pulled_at';

    let [meta] = await db
      .select({ value: syncMetadata.value })
      .from(syncMetadata)
      .where(eq(syncMetadata.key, metaKey))
      .limit(1);

    if (!meta && metaKey !== 'last_pulled_at') {
      [meta] = await db
        .select({ value: syncMetadata.value })
        .from(syncMetadata)
        .where(eq(syncMetadata.key, 'last_pulled_at'))
        .limit(1);
    }

    let currentCursor = meta?.value ?? null;
    let pullIterations = 0;
    const MAX_PULL_ITERATIONS = 10;

    while (pullIterations < MAX_PULL_ITERATIONS) {
      pullIterations++;
      const pullData = await syncApi.pull(currentCursor);

      // 1. Apply incoming folders with Last-Write-Wins (LWW) via Drizzle
      if (pullData.folders && pullData.folders.length > 0) {
        for (const folder of pullData.folders) {
          await upsertFolderFromSync(folder);
        }
      }

      // 2. Apply incoming notes with Last-Write-Wins (LWW) via Drizzle
      if (pullData.notes && pullData.notes.length > 0) {
        for (const note of pullData.notes) {
          await upsertNoteFromSync(note);
        }
      }

      // 3. Apply incoming note_blocks with Last-Write-Wins (LWW) via Drizzle
      if (pullData.note_blocks && pullData.note_blocks.length > 0) {
        for (const block of pullData.note_blocks) {
          await upsertBlockFromSync(block);
        }
      }

      // 4. Apply incoming reminders with Last-Write-Wins (LWW) via Drizzle
      if (pullData.reminders && pullData.reminders.length > 0) {
        for (const reminder of pullData.reminders) {
          await upsertReminderFromSync(reminder);
        }
      }

      // 4b. Apply incoming app-wide user settings (LWW)
      if (pullData.userSettings) {
        await upsertUserSettingsFromSync(pullData.userSettings, user?.id ?? null);
      }

      // 5. Handle delta pagination
      const hasMore =
        pullData.hasMore ??
        ((pullData.folders?.length ?? 0) >= SYNC_CONSTANTS.PULL_LIMIT ||
          (pullData.notes?.length ?? 0) >= SYNC_CONSTANTS.PULL_LIMIT ||
          (pullData.note_blocks?.length ?? 0) >= SYNC_CONSTANTS.PULL_LIMIT ||
          (pullData.reminders?.length ?? 0) >= SYNC_CONSTANTS.PULL_LIMIT);

      if (hasMore) {
        const truncatedEntityTimestamps: string[] = [];

        if (pullData.folders && pullData.folders.length >= SYNC_CONSTANTS.PULL_LIMIT) {
          const maxFolderTime = pullData.folders.reduce(
            (max, f) => (f.updatedAt > max ? f.updatedAt : max),
            ''
          );
          if (maxFolderTime) truncatedEntityTimestamps.push(maxFolderTime);
        }

        if (pullData.notes && pullData.notes.length >= SYNC_CONSTANTS.PULL_LIMIT) {
          const maxNoteTime = pullData.notes.reduce(
            (max, n) => (n.updatedAt > max ? n.updatedAt : max),
            ''
          );
          if (maxNoteTime) truncatedEntityTimestamps.push(maxNoteTime);
        }

        if (pullData.note_blocks && pullData.note_blocks.length >= SYNC_CONSTANTS.PULL_LIMIT) {
          const maxBlockTime = pullData.note_blocks.reduce(
            (max, b) => (b.updatedAt > max ? b.updatedAt : max),
            ''
          );
          if (maxBlockTime) truncatedEntityTimestamps.push(maxBlockTime);
        }

        if (pullData.reminders && pullData.reminders.length >= SYNC_CONSTANTS.PULL_LIMIT) {
          const maxReminderTime = pullData.reminders.reduce(
            (max, r) => (r.updatedAt > max ? r.updatedAt : max),
            ''
          );
          if (maxReminderTime) truncatedEntityTimestamps.push(maxReminderTime);
        }

        let nextCursor: string;
        if (truncatedEntityTimestamps.length > 0) {
          truncatedEntityTimestamps.sort();
          nextCursor = truncatedEntityTimestamps[0];
        } else {
          nextCursor = pullData.serverTimestamp;
        }

        if (nextCursor === currentCursor) {
          await this.saveLastPulledAt(metaKey, pullData.serverTimestamp);
          break;
        }

        currentCursor = nextCursor;
        await this.saveLastPulledAt(metaKey, currentCursor);
      } else {
        await this.saveLastPulledAt(metaKey, pullData.serverTimestamp);
        useSyncStore.getState().setLastSyncedAt(pullData.serverTimestamp);
        break;
      }
    }

    notifySyncComplete();
    void processMediaUploadQueue();
  }
}

export const syncManager = new DesktopSyncManager();
