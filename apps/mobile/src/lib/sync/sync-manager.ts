import { AppState, type AppStateStatus } from 'react-native';
import NetInfo from '@react-native-community/netinfo';
import * as Crypto from 'expo-crypto';
import * as Ably from 'ably';
import { eq } from 'drizzle-orm';
import { db } from '@/db/client';
import { syncMetadata } from '@/db/schema';
import { SYNC_CONSTANTS } from '@repo/utils/constants';
import { log } from '@repo/utils';
import type {
  FolderMutationPayload,
  NoteMutationPayload,
  BlockMutationPayload,
  FolderChanges,
  NoteChanges,
  BlockChanges,
  ReminderMutationPayload,
  ReminderChanges,
  UserSettings,
  UserSettingsSyncPayload,
} from '@repo/types';
import { useAuthStore } from '../auth/auth-store';
import { upsertFolderFromSync, migrateGuestFolders } from '../queries/folders';
import { upsertNoteFromSync, migrateGuestNotes } from '../queries/notes';
import { upsertBlockFromSync } from '../queries/note-blocks';
import { upsertReminderFromSync } from '../queries/reminders';
import { upsertUserSettingsFromSync } from '../queries/user-settings';
import {
  reconcileUnsyncedMedia,
  processMediaUploadQueue,
  seedHistoricalMediaOutboxOnce,
} from '../media/upload-service';
import {
  getOutboxCount,
  getPendingOutbox,
  markOutboxInFlight,
  markOutboxSuccess,
  markOutboxFailed,
  markOutboxRejectedPermanent,
  resetInFlightOnStartup,
  pruneStaleOutboxHistory,
} from './outbox';
import {
  registerSyncTrigger,
  flushPendingSyncTrigger,
  cancelPendingSyncTrigger,
} from './sync-events';
import { syncApi } from './sync-api';
import { useSyncStore } from './use-sync';

class SyncManager {
  private isSyncing = false;
  private syncQueued = false;
  private ablyClient: Ably.Realtime | null = null;
  private ablyChannel: Ably.RealtimeChannel | null = null;
  private isInitialized = false;
  private startupPromise: Promise<void> | null = null;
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

      const newId = Crypto.randomUUID();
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
        this.deviceId = Crypto.randomUUID();
      }
      return this.deviceId;
    }
  }

  /**
   * Initializes real-time subscriptions, network listener, and app-state handlers.
   */
  init() {
    if (this.isInitialized) return;
    this.isInitialized = true;

    // Register trigger for reactive outbox enqueueing (eliminates query circular dependency)
    registerSyncTrigger(() => {
      this.sync().catch(() => {});
    });

    // One-time seed for legacy media uploaded prior to outbox tracking (guarded by AsyncStorage)
    void seedHistoricalMediaOutboxOnce();

    // Scan and resume pending media uploads
    void reconcileUnsyncedMedia();
    void processMediaUploadQueue();

    // Reset any stranded in_flight mutations from previous app session crash
    this.startupPromise = resetInFlightOnStartup()
      .then(() => this.updatePendingCount())
      .catch(() => {});

    // Prune completed outbox history older than 48 hours
    void pruneStaleOutboxHistory();

    // 1. Listen for network changes
    NetInfo.addEventListener((state) => {
      log('[Sync:Network]', {
        isConnected: state.isConnected,
        isInternetReachable: state.isInternetReachable,
      });
      if (state.isConnected && state.isInternetReachable) {
        useSyncStore.getState().setStatus('idle');
        flushPendingSyncTrigger();
        this.sync().catch(() => {});
        void processMediaUploadQueue();
      } else {
        useSyncStore.getState().setStatus('offline');
      }
    });

    // 2. Listen for app foregrounding & backgrounding
    AppState.addEventListener('change', (state: AppStateStatus) => {
      log('[Sync:AppState]', { appState: state });
      if (state === 'active') {
        this.sync().catch(() => {});
        void processMediaUploadQueue();
      } else if (state === 'background' || state === 'inactive') {
        // Flush any pending mutation when leaving the foreground
        flushPendingSyncTrigger();
      }
    });

    // 3. Listen for auth state changes
    useAuthStore.subscribe((state, prevState) => {
      // Transition from Guest -> Authenticated
      if (state.isAuthenticated && !prevState.isAuthenticated && state.user) {
        log('[Sync:Auth:Change]', {
          transition: 'guest_to_authenticated',
          userId: state.user.id,
        });
        this.ablyAuthFailures = 0;
        this.migrateGuestNotes(state.user.id)
          .then(() => this.connectRealtime(state.user!.id))
          .then(() => this.sync())
          .catch((err: unknown) => {
            const message = err instanceof Error ? err.message : String(err);
            log('[Sync:Auth:Error]', { error: message });
            console.log('[🚨] [SyncManager] Auth transition error:', message);
          });
      }

      // Transition from Authenticated -> Logged Out
      if (!state.isAuthenticated && prevState.isAuthenticated) {
        log('[Sync:Auth:Change]', { transition: 'logged_out' });
        cancelPendingSyncTrigger();
        this.ablyAuthFailures = 0;
        this.disconnectRealtime();
      }
    });

    // Initial check: if already authenticated on startup
    const authState = useAuthStore.getState();
    if (authState.isAuthenticated && authState.user) {
      this.connectRealtime(authState.user.id).catch(() => {});
      this.sync().catch(() => {});
    } else {
      this.updatePendingCount();
    }
  }

  /**
   * Connects to Ably Realtime to receive sync:invalidate events.
   * Includes 3-strike circuit breaker on repeated authentication failures.
   */
  private async connectRealtime(userId: string) {
    this.disconnectRealtime();

    if (this.ablyAuthFailures >= SYNC_CONSTANTS.ABLY_MAX_AUTH_FAILURES) {
      log(
        '[Sync:Realtime:CircuitBreaker]',
        `Ably auth failures reached max threshold (${this.ablyAuthFailures}/${SYNC_CONSTANTS.ABLY_MAX_AUTH_FAILURES}). Realtime suspended; using HTTP delta polling.`
      );
      return;
    }

    try {
      log('[Sync:Realtime:Connecting]', { userId });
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
          try {
            const freshAuth = await syncApi.getRealtimeAuth();
            this.ablyAuthFailures = 0;
            callback(null, freshAuth.tokenRequest as unknown as Ably.TokenRequest);
          } catch (err: unknown) {
            this.ablyAuthFailures++;
            const errMsg = err instanceof Error ? err.message : String(err);
            log('[Sync:Realtime:AuthCallbackError]', {
              strikes: this.ablyAuthFailures,
              max: SYNC_CONSTANTS.ABLY_MAX_AUTH_FAILURES,
              error: errMsg,
            });
            if (this.ablyAuthFailures >= SYNC_CONSTANTS.ABLY_MAX_AUTH_FAILURES) {
              this.disconnectRealtime();
            }
            callback(errMsg, null);
          }
        },
      });

      this.ablyChannel = this.ablyClient.channels.get(`user:${userId}`);
      this.ablyChannel.subscribe('sync:invalidate', (message: Ably.Message) => {
        const originDeviceId = (message?.data as { originDeviceId?: string } | undefined)
          ?.originDeviceId;
        // Echo filtering: ignore invalidations published by our own local device
        if (originDeviceId && this.deviceId && originDeviceId === this.deviceId) {
          log('[Sync:Realtime:EchoIgnored]', { originDeviceId });
          return;
        }
        log('[Sync:Realtime:InvalidateReceived]', { userId, originDeviceId });
        this.sync().catch(() => {});
      });
      log('[Sync:Realtime:Connected]', { userId });
    } catch (err: unknown) {
      this.ablyAuthFailures++;
      const message = err instanceof Error ? err.message : String(err);
      log('[Sync:Realtime:Error]', {
        strikes: this.ablyAuthFailures,
        max: SYNC_CONSTANTS.ABLY_MAX_AUTH_FAILURES,
        error: message,
      });
      // Ably connection error is non-fatal; sync will continue over polling
    }
  }

  /**
   * Disconnects Ably Realtime.
   */
  private disconnectRealtime() {
    if (this.ablyChannel) {
      try {
        this.ablyChannel.unsubscribe();
      } catch {}
      this.ablyChannel = null;
    }
    if (this.ablyClient) {
      try {
        this.ablyClient.close();
      } catch {}
      this.ablyClient = null;
    }
    log('[Sync:Realtime:Disconnected]');
  }

  /**
   * Updates the reactive pending mutations count for UI display.
   */
  async updatePendingCount() {
    const count = await getOutboxCount();
    useSyncStore.getState().setPendingCount(count);
  }

  /**
   * Migrates local notes and folders created in Guest Mode (strictly where userId IS NULL) to the cloud.
   */
  async migrateGuestNotes(userId?: string) {
    const targetUserId = userId ?? useAuthStore.getState().user?.id;
    if (!targetUserId) return;

    try {
      log('[Sync:GuestMigration:Start]', { targetUserId });
      await migrateGuestFolders(targetUserId);
      await migrateGuestNotes(targetUserId);
      await this.updatePendingCount();
      log('[Sync:GuestMigration:Success]', { targetUserId });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err);
      log('[Sync:GuestMigration:Error]', { error: message });
      console.log('[🚨] [SyncManager] Failed to migrate guest notes:', message);
    }
  }

  /**
   * Pushes all pending outbox mutations to the backend in batches of SYNC_CONSTANTS.BATCH_SIZE.
   */
  async push(): Promise<void> {
    const { isAuthenticated } = useAuthStore.getState();
    if (!isAuthenticated) return;

    const deviceId = await this.getDeviceId();
    let batchIndex = 0;

    while (true) {
      const items = await getPendingOutbox(SYNC_CONSTANTS.BATCH_SIZE);
      if (items.length === 0) {
        break;
      }

      const batchIds = items.map((i) => i.id);
      await markOutboxInFlight(batchIds);

      // Map mutationId directly to outbox row ID for 1-to-1 per-item resolution
      const outboxByMutationId = new Map(items.map((i) => [i.mutationId, i.id]));

      const folderMutations: FolderMutationPayload[] = [];
      const noteMutations: NoteMutationPayload[] = [];
      const blockMutations: BlockMutationPayload[] = [];
      const reminderMutations: ReminderMutationPayload[] = [];
      let userSettingsMutation: UserSettingsSyncPayload | undefined;

      for (const item of items) {
        try {
          let payloadData: Record<string, unknown> = {};
          try {
            payloadData = JSON.parse(item.payload);
          } catch {
            payloadData = {};
          }

          const changes = (payloadData.changes ?? payloadData) as
            | FolderChanges
            | NoteChanges
            | BlockChanges
            | ReminderChanges
            | UserSettings;
          const version = payloadData.version as number | undefined;
          const updatedAt = (payloadData.updatedAt as string | undefined) || item.updatedAt;
          const mutationId = item.mutationId || `mob-${item.entity}:${item.action}:${item.id}`;

          if (item.entity === 'folders') {
            folderMutations.push({
              id: item.entityId,
              mutationId,
              action: item.action,
              version,
              updatedAt,
              changes: changes as FolderChanges,
            });
          } else if (item.entity === 'notes') {
            const noteChanges = changes as NoteChanges;
            if (noteChanges.tags && typeof noteChanges.tags === 'string') {
              try {
                noteChanges.tags = JSON.parse(noteChanges.tags);
              } catch {
                noteChanges.tags = [];
              }
            }
            noteMutations.push({
              id: item.entityId,
              mutationId,
              action: item.action,
              version,
              updatedAt,
              changes: noteChanges,
            });
          } else if (item.entity === 'note_blocks') {
            blockMutations.push({
              id: item.entityId,
              mutationId,
              action: item.action,
              version,
              updatedAt,
              changes: changes as BlockChanges,
            });
          } else if (item.entity === 'reminders') {
            reminderMutations.push({
              id: item.entityId,
              mutationId,
              action: item.action,
              version,
              updatedAt,
              changes: changes as ReminderChanges,
            });
          } else if (item.entity === 'user_settings') {
            userSettingsMutation = {
              mutationId,
              background: (changes as UserSettings).background ?? null,
              updatedAt,
            };
          }
        } catch (parseErr: unknown) {
          const message = parseErr instanceof Error ? parseErr.message : String(parseErr);
          log('[Sync:Push:ParseError]', { error: message });
          console.warn('[SyncManager] Failed to format outbox payload:', message);
        }
      }

      batchIndex++;

      log('[Sync:Push:Dispatch]', {
        syncBatchCount: batchIndex,
        itemsCount: items.length,
        foldersCount: folderMutations.length,
        notesCount: noteMutations.length,
        blocksCount: blockMutations.length,
        remindersCount: reminderMutations.length,
        deviceId,
      });

      try {
        const response = await syncApi.push({
          deviceId,
          clientTimestamp: new Date().toISOString(),
          folders: folderMutations,
          notes: noteMutations,
          note_blocks: blockMutations,
          reminders: reminderMutations,
          ...(userSettingsMutation ? { userSettings: userSettingsMutation } : {}),
        });

        // Process per-item acknowledgements
        if (response.appliedMutationIds && Array.isArray(response.appliedMutationIds)) {
          const successOutboxIds = response.appliedMutationIds
            .map((id) => outboxByMutationId.get(id))
            .filter((id): id is string => Boolean(id));

          if (successOutboxIds.length > 0) {
            await markOutboxSuccess(successOutboxIds);
          }
        } else {
          await markOutboxSuccess(batchIds);
        }

        // Process per-item rejections
        if (response.rejected && Array.isArray(response.rejected)) {
          for (const rej of response.rejected) {
            const outboxId = outboxByMutationId.get(rej.mutationId);
            if (!outboxId) continue;

            if (rej.retryable === false) {
              await markOutboxRejectedPermanent(
                [outboxId],
                `${rej.code}: ${rej.reason}`
              );
            } else {
              await markOutboxFailed(
                [outboxId],
                undefined,
                `${rej.code}: ${rej.reason}`
              );
            }
          }
        }

        // Handle unconfirmed outbox items (items sent in batch but not acknowledged by server)
        const acknowledgedMutationIds = new Set([
          ...(response.appliedMutationIds ?? []),
          ...(response.rejected ?? []).map((r) => r.mutationId),
        ]);
        const unconfirmedOutboxIds = items
          .filter((item) => {
            const mutId =
              item.mutationId || `mob-${item.entity}:${item.action}:${item.id}`;
            return !acknowledgedMutationIds.has(mutId);
          })
          .map((item) => item.id);
        if (unconfirmedOutboxIds.length > 0) {
          await markOutboxFailed(
            unconfirmedOutboxIds,
            undefined,
            'Mutation unconfirmed by server push response',
          );
        }

        log('[Sync:Push:Success]', {
          itemsCount: items.length,
          appliedCount: response.appliedMutationIds?.length ?? items.length,
          rejectedCount: response.rejected?.length ?? 0,
        });
      } catch (err: unknown) {
        const errorObj = err as {
          status?: number;
          response?: { status?: number };
          message?: string;
        };
        const status = errorObj?.status ?? errorObj?.response?.status;
        const errorMessage = errorObj?.message || 'Push failed';

        log('[Sync:Push:Error]', {
          batchCount: batchIds.length,
          status,
          error: errorMessage,
        });

        await markOutboxFailed(batchIds, status, errorMessage);
        throw err;
      }
    }

    await this.updatePendingCount();
  }

  /**
   * Pulls all updated deltas from the backend since last_pulled_at scoped to the active user.
   */
  async pull(): Promise<void> {
    const { isAuthenticated, user } = useAuthStore.getState();
    if (!isAuthenticated) return;

    // Read last pulled timestamp scoped to the authenticated user ID
    const pullCursorKey = `last_pulled_at:${user?.id ?? 'default'}`;
    const [meta] = await db
      .select()
      .from(syncMetadata)
      .where(eq(syncMetadata.key, pullCursorKey))
      .limit(1);

    let currentSince = meta?.value ?? null;
    log('[Sync:Pull:Request]', { cursorKey: pullCursorKey, since: currentSince ?? 'epoch' });

    try {
      // Loop up to 10 pages to drain paginated server updates if large batch returned
      for (let page = 0; page < 10; page++) {
        const response = await syncApi.pull(currentSince);

        // Apply Folders via unified queries module
        for (const f of response.folders) {
          await upsertFolderFromSync({ ...f, userId: user?.id });
        }

        // Apply Notes via unified queries module (adapts native string[] tags to SQLite JSON)
        for (const n of response.notes) {
          await upsertNoteFromSync({ ...n, userId: user?.id });
        }

        // Apply Note Blocks (LWW — skips if local is newer)
        if (response.note_blocks?.length) {
          for (const b of response.note_blocks) {
            await upsertBlockFromSync(b);
          }
        }

        // Apply Reminders (LWW)
        if (response.reminders?.length) {
          for (const r of response.reminders) {
            await upsertReminderFromSync({ ...r, userId: user?.id });
          }
        }

        // Apply App-Wide User Settings (LWW)
        if (response.userSettings) {
          await upsertUserSettingsFromSync(response.userSettings, user?.id ?? null);
        }

        // Save new user-scoped checkpoint
        await db
          .insert(syncMetadata)
          .values({
            key: pullCursorKey,
            value: response.serverTimestamp,
            updatedAt: new Date().toISOString(),
          })
          .onConflictDoUpdate({
            target: syncMetadata.key,
            set: {
              value: response.serverTimestamp,
              updatedAt: new Date().toISOString(),
            },
          });

        useSyncStore.getState().setLastSyncedAt(response.serverTimestamp);
        log('[Sync:Pull:Success]', {
          page,
          foldersCount: response.folders.length,
          notesCount: response.notes.length,
          blocksCount: response.note_blocks?.length ?? 0,
          remindersCount: response.reminders?.length ?? 0,
          serverTimestamp: response.serverTimestamp,
        });

        const hasMore =
          response.folders.length >= SYNC_CONSTANTS.PULL_LIMIT ||
          response.notes.length >= SYNC_CONSTANTS.PULL_LIMIT ||
          (response.note_blocks?.length ?? 0) >= SYNC_CONSTANTS.PULL_LIMIT ||
          (response.reminders?.length ?? 0) >= SYNC_CONSTANTS.PULL_LIMIT;

        if (!hasMore || response.serverTimestamp === currentSince) {
          break;
        }

        currentSince = response.serverTimestamp;
      }
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err);
      log('[Sync:Pull:Error]', { error: message });
      throw err;
    }
  }

  private async getLastPulledAt(): Promise<string | null> {
    const { user } = useAuthStore.getState();
    const pullCursorKey = `last_pulled_at:${user?.id ?? 'default'}`;
    const [meta] = await db
      .select()
      .from(syncMetadata)
      .where(eq(syncMetadata.key, pullCursorKey))
      .limit(1);
    return meta?.value ?? null;
  }

  /**
   * Runs an end-to-end sync cycle (pre-flight status check, then push/pull only if needed).
   */
  async sync(): Promise<void> {
    const { isAuthenticated } = useAuthStore.getState();
    if (!isAuthenticated) return;

    if (this.startupPromise) {
      await this.startupPromise;
    }

    if (this.isSyncing) {
      this.syncQueued = true;
      return;
    }

    this.isSyncing = true;
    log('[Sync:Cycle:Start]');

    try {
      const [pendingCount, lastPulledAt] = await Promise.all([
        getOutboxCount(),
        this.getLastPulledAt(),
      ]);
      const status = await syncApi.status(lastPulledAt);

      if (pendingCount === 0 && !status.needsSync) {
        useSyncStore.getState().setLastSyncedAt(status.serverTimestamp);
        useSyncStore.getState().setStatus('idle');
        log('[Sync:Cycle:UpToDate]', { serverTimestamp: status.serverTimestamp });
        return;
      }

      useSyncStore.getState().setStatus('syncing');
      if (pendingCount > 0) {
        await this.push();
      }
      if (status.needsSync) {
        await this.pull();
      }
      useSyncStore.getState().setStatus('idle');
      log('[Sync:Cycle:Success]');
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err);
      log('[Sync:Cycle:Error]', { error: message });
      console.log('[🚨] [SyncManager] Sync failed:', message);
      // Exit cleanly on failure — no backoff or auto-retry timer; next sync will retry
      this.syncQueued = false;
      useSyncStore.getState().setStatus('idle');
    } finally {
      this.isSyncing = false;
      await this.updatePendingCount();

      if (this.syncQueued) {
        this.syncQueued = false;
        void this.sync().catch(() => {});
      }
    }
  }
}

export const syncManager = new SyncManager();
