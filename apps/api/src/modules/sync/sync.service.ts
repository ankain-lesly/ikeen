import {
  BadRequestException,
  Injectable,
  Logger,
  UnprocessableEntityException,
} from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service.js';
import { AblyService } from '../ably/ably.service.js';
import { FoldersService } from '../folders/folders.service.js';
import { NotesService } from '../notes/notes.service.js';
import { RemindersService } from '../reminders/reminders.service.js';
import { EnvService } from '../../config/env.service.js';
import { SyncPushDto } from './dto/sync-push.dto.js';
import { CheckUpdatesQueryDto } from './dto/check-updates.dto.js';
import { UpdateAppReleaseConfigDto } from './dto/update-app-release-config.dto.js';
import {
  APP_RELEASES,
  APP_STORE_PLATFORMS,
  STORE_URLS,
  getReleaseByVersion,
} from './app-updates.registry.js';
import type {
  SyncPullResponse,
  SyncPushResponse,
  SyncStatusResponse,
  SyncMutationRejection,
  SyncRejectionCode,
  SyncEntityType,
  SyncMutationBase,
  AppUpdateInfo,
  AdminAppReleasesResponse,
  AppReleasePlatformConfig,
  AppStorePlatform,
} from '@repo/types/sync';
import type { Note } from '@repo/types/notes';
import { SYNC_CONSTANTS as SHARED_SYNC_CONSTANTS } from '@repo/utils/constants';
import { unpackServerNoteBlock } from '../notes/block-content.codec.js';
import type { LwwUpsertResult } from './lww.util.js';

const SYNC_CONSTANTS = {
  ...SHARED_SYNC_CONSTANTS,
  PULL_OVERLAP_MS: 2000,
  PUSH_CONCURRENCY: 5,
};

@Injectable()
export class SyncService {
  private readonly logger = new Logger(SyncService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly ablyService: AblyService,
    private readonly foldersService: FoldersService,
    private readonly notesService: NotesService,
    private readonly remindersService: RemindersService,
    private readonly env: EnvService,
  ) {}

  /**
   * Generates an Ably token request for client-side WebSocket authorization.
   */
  async createRealtimeAuth(userId: string) {
    return this.ablyService.createRealtimeAuth(userId);
  }

  /**
   * Folds multiple incoming mutations for the same entity ID in ascending updatedAt order
   * so each entity is applied once while all folded mutationIds are acknowledged.
   */
  private compactMutations<T extends SyncMutationBase>(
    mutations: T[],
  ): Array<{ mutation: T; mutationIds: string[] }> {
    const byId = new Map<string, T[]>();
    for (const m of mutations) {
      const list = byId.get(m.id);
      if (list) list.push(m);
      else byId.set(m.id, [m]);
    }

    const compacted: Array<{ mutation: T; mutationIds: string[] }> = [];
    for (const group of byId.values()) {
      if (group.length === 1) {
        const only = group[0]!;
        compacted.push({
          mutation: only,
          mutationIds: only.mutationId ? [only.mutationId] : [],
        });
        continue;
      }

      group.sort(
        (a, b) => new Date(a.updatedAt).getTime() - new Date(b.updatedAt).getTime(),
      );

      let mergedChanges: Record<string, unknown> = {};
      const mutationIds: string[] = [];
      let latest = group[0]!;

      for (const item of group) {
        if (item.mutationId) mutationIds.push(item.mutationId);
        if (item.action === 'delete') {
          mergedChanges = {
            deletedAt:
              (item.changes as Record<string, unknown>)?.deletedAt ??
              new Date().toISOString(),
          };
        } else {
          mergedChanges = {
            ...mergedChanges,
            ...(item.changes as Record<string, unknown>),
          };
        }
        latest = item;
      }

      compacted.push({
        mutation: {
          ...latest,
          changes: mergedChanges,
        } as T,
        mutationIds,
      });
    }

    return compacted;
  }

  /**
   * Processes a group of distinct entity mutations in bounded concurrent chunks with
   * per-item error isolation so one failing item never aborts the rest of the batch.
   */
  private async processMutations<T extends SyncMutationBase>(
    entity: SyncEntityType,
    mutations: T[] | undefined,
    applyFn: (mutation: T) => Promise<LwwUpsertResult>,
    appliedMutationIds: string[],
    rejected: SyncMutationRejection[],
  ): Promise<boolean> {
    if (!mutations || mutations.length === 0) return false;

    const compacted = this.compactMutations(mutations);
    let anyApplied = false;

    for (let i = 0; i < compacted.length; i += SYNC_CONSTANTS.PUSH_CONCURRENCY) {
      const chunk = compacted.slice(i, i + SYNC_CONSTANTS.PUSH_CONCURRENCY);
      const results = await Promise.allSettled(
        chunk.map((entry) => applyFn(entry.mutation)),
      );

      for (let j = 0; j < chunk.length; j++) {
        const entry = chunk[j]!;
        const settled = results[j]!;

        if (settled.status === 'fulfilled') {
          const outcome = settled.value;
          if (outcome.rejected) {
            for (const mutationId of entry.mutationIds) {
              rejected.push({
                mutationId,
                id: entry.mutation.id,
                entity,
                code: outcome.rejected.code,
                reason: outcome.rejected.reason,
                retryable: outcome.rejected.retryable,
              });
            }
          } else {
            appliedMutationIds.push(...entry.mutationIds);
            if (outcome.applied) anyApplied = true;
          }
        } else {
          const err = settled.reason;
          const code: SyncRejectionCode =
            err instanceof UnprocessableEntityException
              ? 'PARENT_NOT_FOUND'
              : 'INTERNAL_ERROR';
          const reason = err instanceof Error ? err.message : String(err);
          this.logger.warn(
            `[Sync:Push:ItemRejected] entity=${entity} id=${entry.mutation.id} code=${code}: ${reason}`,
          );
          for (const mutationId of entry.mutationIds) {
            rejected.push({
              mutationId,
              id: entry.mutation.id,
              entity,
              code,
              reason,
              retryable: true,
            });
          }
        }
      }
    }

    return anyApplied;
  }

  /**
   * Processes a batch push of client-side outbox mutations with LWW and per-item isolation.
   */
  async push(userId: string, dto: SyncPushDto): Promise<SyncPushResponse> {
    const startTime = Date.now();
    const touchedEntities: string[] = [];
    const appliedMutationIds: string[] = [];
    const rejected: SyncMutationRejection[] = [];

    this.logger.debug(
      `[Sync:Push:Received] userId=${userId} folders=${dto.folders?.length ?? 0} notes=${dto.notes?.length ?? 0} note_blocks=${dto.note_blocks?.length ?? 0} reminders=${dto.reminders?.length ?? 0}`,
    );

    try {
      // 1. Process Folders
      const foldersTouched = await this.processMutations(
        'folders',
        dto.folders,
        (f) => this.foldersService.upsertWithLww(userId, f, dto.deviceId),
        appliedMutationIds,
        rejected,
      );
      if (foldersTouched) touchedEntities.push('folders');

      // 2. Process Notes
      const notesTouched = await this.processMutations(
        'notes',
        dto.notes,
        (n) => this.notesService.upsertWithLww(userId, n, dto.deviceId),
        appliedMutationIds,
        rejected,
      );
      if (notesTouched) touchedEntities.push('notes');

      // 3. Process Note Blocks
      const blocksTouched = await this.processMutations(
        'note_blocks',
        dto.note_blocks,
        (b) => this.notesService.upsertBlockWithLww(userId, b, dto.deviceId),
        appliedMutationIds,
        rejected,
      );
      if (blocksTouched) touchedEntities.push('note_blocks');

      // 4. Process Reminders
      const remindersTouched = await this.processMutations(
        'reminders',
        dto.reminders,
        (r) => this.remindersService.upsertWithLww(userId, r, dto.deviceId),
        appliedMutationIds,
        rejected,
      );
      if (remindersTouched) touchedEntities.push('reminders');

      // 5. Process User Settings (LWW on user_settings.updatedAt)
      if (dto.userSettings && this.prisma.userSettings) {
        const incomingTs = new Date(dto.userSettings.updatedAt);
        const existingSettings = await this.prisma.userSettings.findUnique({
          where: { userId },
        });
        const shouldApplySettings =
          !existingSettings ||
          (!Number.isNaN(incomingTs.getTime()) &&
            incomingTs > existingSettings.updatedAt);
        if (shouldApplySettings) {
          let bgValue: unknown = undefined;
          if (dto.userSettings.background !== undefined) {
            if (dto.userSettings.background === null) {
              bgValue = null;
            } else {
              const { localUri: _stripped, ...rest } = dto.userSettings.background;
              bgValue = rest;
            }
          }
          if (existingSettings) {
            await this.prisma.userSettings.update({
              where: { userId },
              data: {
                ...(bgValue !== undefined ? { background: bgValue as never } : {}),
              },
            });
          } else {
            await this.prisma.userSettings.create({
              data: {
                userId,
                ...(bgValue !== undefined ? { background: bgValue as never } : {}),
              },
            });
          }
          touchedEntities.push('user_settings');
        }
        if (dto.userSettings.mutationId) {
          appliedMutationIds.push(dto.userSettings.mutationId);
        }
      }

      const serverTimestamp = new Date().toISOString();

      // Broadcast invalidation ping over Ably to alert other devices of this user
      if (touchedEntities.length > 0) {
        this.ablyService
          .publishInvalidation(userId, touchedEntities, dto.deviceId)
          .catch(() => {});
      }

      this.logger.log(
        `[Sync:Push:Success] userId=${userId} touched=[${touchedEntities.join(', ')}] applied=${appliedMutationIds.length} rejected=${rejected.length} duration=${Date.now() - startTime}ms`,
      );

      return {
        success: rejected.length === 0,
        serverTimestamp,
        appliedMutationIds,
        hasMore: false,
        rejected,
      };
    } catch (err: unknown) {
      const errorMessage = err instanceof Error ? err.message : String(err);
      this.logger.error(
        `[Sync:Push:Error] userId=${userId}: ${errorMessage}`,
        err,
      );
      throw err;
    }
  }

  /**
   * Fetches all entity deltas (including soft deletes) updated since `since` (with overlap window).
   * Pull limits are enforced internally via SYNC_CONSTANTS.PULL_LIMIT.
   */
  async pull(userId: string, since?: string): Promise<SyncPullResponse> {
    const serverTimestamp = new Date().toISOString();
    const parsedSince = since ? new Date(since) : null;
    const effectiveSince =
      parsedSince && !Number.isNaN(parsedSince.getTime())
        ? new Date(Math.max(0, parsedSince.getTime() - SYNC_CONSTANTS.PULL_OVERLAP_MS))
        : new Date(0);

    this.logger.debug(
      `[Sync:Pull:Received] userId=${userId} since=${since ?? 'epoch'} limit=${SYNC_CONSTANTS.PULL_LIMIT}`,
    );

    try {
      const [folders, notes, noteBlocks, reminders, userSettingsRow] = await Promise.all([
        this.prisma.folder.findMany({
          where: {
            userId,
            updatedAt: { gte: effectiveSince },
          },
          select: {
            id: true,
            name: true,
            color: true,
            icon: true,
            isLocked: true,
            pinCode: true,
            sortOrder: true,
            version: true,
            createdAt: true,
            updatedAt: true,
            deletedAt: true,
          },
          take: SYNC_CONSTANTS.PULL_LIMIT,
          orderBy: { updatedAt: 'asc' },
        }),
        this.prisma.note.findMany({
          where: {
            userId,
            updatedAt: { gte: effectiveSince },
          },
          select: {
            id: true,
            folderId: true,
            title: true,
            content: true,
            tags: true,
            isPinned: true,
            isArchived: true,
            summary: true,
            settings: true,
            version: true,
            createdAt: true,
            updatedAt: true,
            deletedAt: true,
          },
          take: SYNC_CONSTANTS.PULL_LIMIT,
          orderBy: { updatedAt: 'asc' },
        }),
        this.prisma.noteBlock.findMany({
          where: {
            note: { userId },
            updatedAt: { gte: effectiveSince },
          },
          select: {
            id: true,
            noteId: true,
            type: true,
            position: true,
            content: true,
            version: true,
            createdAt: true,
            updatedAt: true,
            deletedAt: true,
          },
          take: SYNC_CONSTANTS.PULL_LIMIT,
          orderBy: { updatedAt: 'asc' },
        }),
        this.prisma.reminder.findMany({
          where: {
            userId,
            updatedAt: { gte: effectiveSince },
          },
          select: {
            id: true,
            userId: true,
            noteId: true,
            title: true,
            dueAt: true,
            repeat: true,
            repeatInterval: true,
            maxRepeats: true,
            repeatCount: true,
            isCompleted: true,
            notificationId: true,
            createdAt: true,
            updatedAt: true,
            deletedAt: true,
          },
          take: SYNC_CONSTANTS.PULL_LIMIT,
          orderBy: { updatedAt: 'asc' },
        }),
        this.prisma.userSettings?.findFirst
          ? this.prisma.userSettings.findFirst({
              where: {
                userId,
                updatedAt: { gte: effectiveSince },
              },
            })
          : Promise.resolve(null),
      ]);

      this.logger.log(
        `[Sync:Pull:Success] userId=${userId} folders=${folders.length} notes=${notes.length} note_blocks=${noteBlocks.length} reminders=${reminders.length}`,
      );

      // Clamp cursor timestamp to the newest returned item among truncated collections to prevent delta skipping
      const truncatedTimes: number[] = [];
      if (folders.length >= SYNC_CONSTANTS.PULL_LIMIT && folders[folders.length - 1]?.updatedAt) {
        truncatedTimes.push(folders[folders.length - 1].updatedAt.getTime());
      }
      if (notes.length >= SYNC_CONSTANTS.PULL_LIMIT && notes[notes.length - 1]?.updatedAt) {
        truncatedTimes.push(notes[notes.length - 1].updatedAt.getTime());
      }
      if (noteBlocks.length >= SYNC_CONSTANTS.PULL_LIMIT && noteBlocks[noteBlocks.length - 1]?.updatedAt) {
        truncatedTimes.push(noteBlocks[noteBlocks.length - 1].updatedAt.getTime());
      }

      if (reminders.length >= SYNC_CONSTANTS.PULL_LIMIT && reminders[reminders.length - 1]?.updatedAt) {
        truncatedTimes.push(reminders[reminders.length - 1].updatedAt.getTime());
      }

      const effectiveTimestamp =
        truncatedTimes.length > 0
          ? new Date(Math.min(...truncatedTimes)).toISOString()
          : serverTimestamp;

      const hasMore =
        folders.length >= SYNC_CONSTANTS.PULL_LIMIT ||
        notes.length >= SYNC_CONSTANTS.PULL_LIMIT ||
        noteBlocks.length >= SYNC_CONSTANTS.PULL_LIMIT ||
        reminders.length >= SYNC_CONSTANTS.PULL_LIMIT;

      return {
        serverTimestamp: effectiveTimestamp,
        hasMore,
        folders: folders.map((f) => ({
          id: f.id,
          name: f.name,
          color: f.color,
          icon: f.icon,
          isLocked: f.isLocked,
          pinCode: f.pinCode,
          sortOrder: f.sortOrder,
          version: f.version ?? 1,
          createdAt: f.createdAt.toISOString(),
          updatedAt: f.updatedAt.toISOString(),
          deletedAt: f.deletedAt ? f.deletedAt.toISOString() : null,
        })),
        notes: notes.map((n) => ({
          id: n.id,
          folderId: n.folderId,
          title: n.title,
          content: n.content,
          tags: n.tags,
          isPinned: n.isPinned,
          isArchived: n.isArchived,
          summary: n.summary,
          settings: (n.settings ?? null) as Note['settings'],
          version: n.version ?? 1,
          createdAt: n.createdAt.toISOString(),
          updatedAt: n.updatedAt.toISOString(),
          deletedAt: n.deletedAt ? n.deletedAt.toISOString() : null,
        })),
        note_blocks: noteBlocks.map(unpackServerNoteBlock),

        reminders: reminders.map((r) => ({
          id: r.id,
          userId: r.userId,
          noteId: r.noteId,
          title: r.title,
          dueAt: r.dueAt.toISOString(),
          repeat: r.repeat as any,
          repeatInterval: r.repeatInterval ?? null,
          maxRepeats: r.maxRepeats ?? null,
          repeatCount: r.repeatCount ?? 0,
          isCompleted: r.isCompleted,
          notificationId: r.notificationId,
          createdAt: r.createdAt.toISOString(),
          updatedAt: r.updatedAt.toISOString(),
          deletedAt: r.deletedAt ? r.deletedAt.toISOString() : null,
        })),
        ...(userSettingsRow
          ? {
              userSettings: {
                id: userSettingsRow.id,
                userId: userSettingsRow.userId,
                background: (userSettingsRow.background ?? null) as any,
                createdAt: userSettingsRow.createdAt.toISOString(),
                updatedAt: userSettingsRow.updatedAt.toISOString(),
              },
            }
          : {}),
      };
    } catch (err: unknown) {
      const errorMessage = err instanceof Error ? err.message : String(err);
      this.logger.error(
        `[Sync:Pull:Error] userId=${userId}: ${errorMessage}`,
        err,
      );
      throw err;
    }
  }

  /**
   * Lightweight pre-flight check to determine whether the user has remote updates newer than `since`.
   */
  async getStatus(userId: string, since?: string): Promise<SyncStatusResponse> {
    const serverTimestamp = new Date().toISOString();
    if (!since) {
      return {
        needsSync: true,
        latestUpdatedAt: null,
        serverTimestamp,
      };
    }

    const sinceDate = new Date(since);
    if (Number.isNaN(sinceDate.getTime())) {
      return {
        needsSync: true,
        latestUpdatedAt: null,
        serverTimestamp,
      };
    }

    const [folderAgg, noteAgg, blockAgg, reminderAgg, settingsAgg] = await Promise.all([
      this.prisma.folder.aggregate({
        where: { userId },
        _max: { updatedAt: true },
      }),
      this.prisma.note.aggregate({
        where: { userId },
        _max: { updatedAt: true },
      }),
      this.prisma.noteBlock.aggregate({
        where: { note: { userId } },
        _max: { updatedAt: true },
      }),
      this.prisma.reminder.aggregate({
        where: { userId },
        _max: { updatedAt: true },
      }),
      this.prisma.userSettings?.aggregate
        ? this.prisma.userSettings.aggregate({
            where: { userId },
            _max: { updatedAt: true },
          })
        : Promise.resolve({ _max: { updatedAt: null } }),
    ]);

    const timestamps = [
      folderAgg._max?.updatedAt,
      noteAgg._max?.updatedAt,
      blockAgg._max?.updatedAt,
      reminderAgg._max?.updatedAt,
      settingsAgg._max?.updatedAt,
    ].filter((d): d is Date => d instanceof Date);

    const latestUpdatedAt =
      timestamps.length > 0
        ? new Date(Math.max(...timestamps.map((d) => d.getTime())))
        : null;

    return {
      needsSync: Boolean(
        latestUpdatedAt && latestUpdatedAt.getTime() > sinceDate.getTime(),
      ),
      latestUpdatedAt: latestUpdatedAt ? latestUpdatedAt.toISOString() : null,
      serverTimestamp,
    };
  }

  /**
   * Retrieves app update information for mobile clients strictly from DB config.
   * Defaults to no updates (`version: '0.0.0'`) when unconfigured or disabled.
   */
  async getAppUpdates(query?: CheckUpdatesQueryDto): Promise<AppUpdateInfo> {
    const platform: AppStorePlatform =
      query?.platform?.toLowerCase() === 'ios' ? 'ios' : 'android';
    const url = STORE_URLS[platform];

    const config = await this.prisma.appReleaseConfig.findUnique({
      where: { platform },
    });

    const release = config?.activeVersion
      ? getReleaseByVersion(config.activeVersion)
      : undefined;

    if (!config || !release) {
      return {
        version: '0.0.0',
        build: 0,
        mandatory: false,
        title: '',
        description: '',
        url,
      };
    }

    const mandatory =
      config.mandatory ||
      Boolean(
        query?.currentVersion &&
          config.minRequiredVersion &&
          this.isOlderVersion(query.currentVersion, config.minRequiredVersion),
      );

    return {
      version: release.version,
      build: release.build,
      mandatory,
      title: release.title,
      description: release.notes.join('\n• '),
      url,
    };
  }

  /**
   * Admin: returns all registry releases alongside current per-platform DB configs.
   */
  async getAdminAppReleases(): Promise<AdminAppReleasesResponse> {
    const rows = await this.prisma.appReleaseConfig.findMany();
    const byPlatform = new Map(rows.map((r) => [r.platform, r]));

    const buildConfig = (
      platform: AppStorePlatform,
    ): AppReleasePlatformConfig => {
      const row = byPlatform.get(platform);
      return {
        platform,
        activeVersion: row?.activeVersion ?? null,
        minRequiredVersion: row?.minRequiredVersion ?? null,
        mandatory: row?.mandatory ?? false,
        storeUrl: STORE_URLS[platform],
        updatedAt: row?.updatedAt ? row.updatedAt.toISOString() : null,
        updatedBy: row?.updatedBy ?? null,
      };
    };

    return {
      releases: APP_RELEASES,
      configs: {
        android: buildConfig('android'),
        ios: buildConfig('ios'),
      },
    };
  }

  /**
   * Admin: updates the active release pointer and mandatory constraints for a platform.
   */
  async updateAdminAppReleaseConfig(
    rawPlatform: string,
    dto: UpdateAppReleaseConfigDto,
    adminUserId: string,
  ): Promise<AppReleasePlatformConfig> {
    const normalized = rawPlatform.toLowerCase();
    if (!APP_STORE_PLATFORMS.includes(normalized as AppStorePlatform)) {
      throw new BadRequestException(
        `Invalid platform "${rawPlatform}". Expected one of: ${APP_STORE_PLATFORMS.join(', ')}`,
      );
    }
    const platform = normalized as AppStorePlatform;

    if (
      dto.activeVersion !== undefined &&
      dto.activeVersion !== null &&
      !getReleaseByVersion(dto.activeVersion)
    ) {
      throw new BadRequestException(
        `Unknown activeVersion "${dto.activeVersion}". Must match a version in APP_RELEASES.`,
      );
    }

    if (
      dto.minRequiredVersion !== undefined &&
      dto.minRequiredVersion !== null &&
      !getReleaseByVersion(dto.minRequiredVersion)
    ) {
      throw new BadRequestException(
        `Unknown minRequiredVersion "${dto.minRequiredVersion}". Must match a version in APP_RELEASES.`,
      );
    }

    const updated = await this.prisma.appReleaseConfig.upsert({
      where: { platform },
      create: {
        platform,
        activeVersion: dto.activeVersion ?? null,
        minRequiredVersion: dto.minRequiredVersion ?? null,
        mandatory: dto.mandatory ?? false,
        updatedBy: adminUserId,
      },
      update: {
        ...(dto.activeVersion !== undefined
          ? { activeVersion: dto.activeVersion }
          : {}),
        ...(dto.minRequiredVersion !== undefined
          ? { minRequiredVersion: dto.minRequiredVersion }
          : {}),
        ...(dto.mandatory !== undefined ? { mandatory: dto.mandatory } : {}),
        updatedBy: adminUserId,
      },
    });

    this.logger.log(
      `[AppReleases:Updated] platform=${platform} activeVersion=${updated.activeVersion ?? 'none'} minRequiredVersion=${updated.minRequiredVersion ?? 'none'} mandatory=${updated.mandatory} by=${adminUserId}`,
    );

    return {
      platform,
      activeVersion: updated.activeVersion,
      minRequiredVersion: updated.minRequiredVersion,
      mandatory: updated.mandatory,
      storeUrl: STORE_URLS[platform],
      updatedAt: updated.updatedAt.toISOString(),
      updatedBy: updated.updatedBy,
    };
  }

  private isOlderVersion(
    currentVersion: string,
    targetVersion: string,
  ): boolean {
    const a = currentVersion.split('.').map(Number);
    const b = targetVersion.split('.').map(Number);
    for (let i = 0; i < Math.max(a.length, b.length); i++) {
      const partA = a[i] || 0;
      const partB = b[i] || 0;
      if (partA < partB) return true;
      if (partA > partB) return false;
    }
    return false;
  }
}
