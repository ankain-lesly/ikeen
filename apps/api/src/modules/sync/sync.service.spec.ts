import { Test, TestingModule } from '@nestjs/testing';
import {
  BadRequestException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { SyncService } from './sync.service.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { AblyService } from '../ably/ably.service.js';
import { FoldersService } from '../folders/folders.service.js';
import { NotesService } from '../notes/notes.service.js';
import { RemindersService } from '../reminders/reminders.service.js';
import { EnvService } from '../../config/env.service.js';
import {
  APP_RELEASES,
  STORE_URLS,
  getLatestRelease,
} from './app-updates.registry.js';

describe('SyncService', () => {
  let service: SyncService;
  let prisma: any;
  let ablyService: any;
  let foldersService: any;
  let notesService: any;
  let remindersService: any;
  let env: Record<string, unknown>;

  beforeEach(async () => {
    prisma = {
      folder: {
        findMany: vi.fn(),
        aggregate: vi.fn().mockResolvedValue({ _max: { updatedAt: null } }),
      },
      noteBlock: {
        findMany: vi.fn().mockResolvedValue([]),
        aggregate: vi.fn().mockResolvedValue({ _max: { updatedAt: null } }),
      },
      note: {
        findMany: vi.fn(),
        aggregate: vi.fn().mockResolvedValue({ _max: { updatedAt: null } }),
      },
      reminder: {
        findMany: vi.fn().mockResolvedValue([]),
        aggregate: vi.fn().mockResolvedValue({ _max: { updatedAt: null } }),
      },
      appReleaseConfig: {
        findUnique: vi.fn().mockResolvedValue(null),
        findMany: vi.fn().mockResolvedValue([]),
        upsert: vi.fn(),
      },
    };

    ablyService = {
      createRealtimeAuth: vi.fn().mockResolvedValue({ enabled: false }),
      publishInvalidation: vi.fn().mockResolvedValue(undefined),
    };

    foldersService = {
      upsertWithLww: vi.fn().mockResolvedValue({ applied: true, folderId: 'f-1' }),
    };

    notesService = {
      upsertWithLww: vi.fn().mockResolvedValue({ applied: true, noteId: 'n-1' }),
      upsertBlockWithLww: vi.fn().mockResolvedValue({ applied: true, blockId: 'b-1' }),
    };

    remindersService = {
      upsertWithLww: vi.fn().mockResolvedValue({ applied: true, reminderId: 'r-1' }),
    };

    env = {};

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        SyncService,
        { provide: PrismaService, useValue: prisma },
        { provide: AblyService, useValue: ablyService },
        { provide: FoldersService, useValue: foldersService },
        { provide: NotesService, useValue: notesService },
        { provide: RemindersService, useValue: remindersService },
        { provide: EnvService, useValue: env },
      ],
    }).compile();

    service = module.get<SyncService>(SyncService);
  });

  describe('getStatus', () => {
    it('returns needsSync=true without querying DB when since is omitted', async () => {
      const result = await service.getStatus('user-1');

      expect(result.needsSync).toBe(true);
      expect(result.latestUpdatedAt).toBeNull();
      expect(result.serverTimestamp).toBeDefined();
      expect(prisma.note.aggregate).not.toHaveBeenCalled();
    });

    it('returns needsSync=false when all entities are older than or equal to since', async () => {
      const older = new Date('2026-12-10T10:00:00.000Z');
      prisma.note.aggregate.mockResolvedValue({ _max: { updatedAt: older } });

      const result = await service.getStatus('user-1', '2026-12-10T10:00:00.000Z');

      expect(result.needsSync).toBe(false);
      expect(result.latestUpdatedAt).toBe(older.toISOString());
    });

    it('returns needsSync=true with latestUpdatedAt when any entity is newer than since', async () => {
      const newerBlock = new Date('2026-12-10T12:30:00.000Z');
      prisma.note.aggregate.mockResolvedValue({
        _max: { updatedAt: new Date('2026-12-10T09:00:00.000Z') },
      });
      prisma.noteBlock.aggregate.mockResolvedValue({
        _max: { updatedAt: newerBlock },
      });

      const result = await service.getStatus('user-1', '2026-12-10T10:00:00.000Z');

      expect(result.needsSync).toBe(true);
      expect(result.latestUpdatedAt).toBe(newerBlock.toISOString());
    });
  });

  describe('push', () => {
    it('should delegate folder and note mutations, return appliedMutationIds, and forward deviceId to Ably', async () => {
      const result = await service.push('user-1', {
        clientTimestamp: new Date().toISOString(),
        deviceId: 'dev-mobile-1',
        folders: [
          {
            id: 'f-1',
            mutationId: 'mob-folders:upsert:f-1',
            action: 'upsert',
            version: 1,
            changes: { name: 'Personal' },
            updatedAt: '2026-09-18T10:00:00.000Z',
          },
        ],
        notes: [
          {
            id: 'n-1',
            mutationId: 'mob-notes:upsert:n-1',
            action: 'upsert',
            version: 1,
            changes: { title: 'My First Note', tags: ['tag1'] },
            updatedAt: '2026-09-18T10:00:00.000Z',
          },
        ],
      });

      expect(result.success).toBe(true);
      expect(result.serverTimestamp).toBeDefined();
      expect(result.appliedMutationIds).toEqual([
        'mob-folders:upsert:f-1',
        'mob-notes:upsert:n-1',
      ]);
      expect(result.rejected).toEqual([]);
      expect(foldersService.upsertWithLww).toHaveBeenCalledWith(
        'user-1',
        expect.objectContaining({ id: 'f-1' }),
        'dev-mobile-1',
      );
      expect(notesService.upsertWithLww).toHaveBeenCalledWith(
        'user-1',
        expect.objectContaining({ id: 'n-1' }),
        'dev-mobile-1',
      );
      expect(ablyService.publishInvalidation).toHaveBeenCalledWith(
        'user-1',
        ['folders', 'notes'],
        'dev-mobile-1',
      );
    });

    it('should compact duplicate mutations for the same entity ID and acknowledge all folded mutationIds', async () => {
      const result = await service.push('user-1', {
        clientTimestamp: new Date().toISOString(),
        notes: [
          {
            id: 'n-1',
            mutationId: 'mob-notes:upsert:m-1',
            action: 'upsert',
            version: 1,
            changes: { title: 'Draft 1', content: 'Body' },
            updatedAt: '2026-09-18T10:00:00.000Z',
          },
          {
            id: 'n-1',
            mutationId: 'mob-notes:upsert:m-2',
            action: 'upsert',
            version: 2,
            changes: { title: 'Final Title' },
            updatedAt: '2026-09-18T10:05:00.000Z',
          },
        ],
      });

      expect(result.success).toBe(true);
      expect(notesService.upsertWithLww).toHaveBeenCalledTimes(1);
      expect(notesService.upsertWithLww).toHaveBeenCalledWith(
        'user-1',
        expect.objectContaining({
          id: 'n-1',
          changes: { title: 'Final Title', content: 'Body' },
        }),
        undefined,
      );
      expect(result.appliedMutationIds).toEqual([
        'mob-notes:upsert:m-1',
        'mob-notes:upsert:m-2',
      ]);
    });

    it('should isolate a failing block mutation without failing valid notes in the same push', async () => {
      notesService.upsertBlockWithLww.mockRejectedValueOnce(
        new UnprocessableEntityException('Cannot upsert block b-1: parent note missing'),
      );

      const result = await service.push('user-1', {
        clientTimestamp: new Date().toISOString(),
        notes: [
          {
            id: 'n-1',
            mutationId: 'mob-notes:upsert:n-1',
            action: 'upsert',
            changes: { title: 'Healthy Note' },
            updatedAt: '2026-09-18T10:00:00.000Z',
          },
        ],
        note_blocks: [
          {
            id: 'b-1',
            mutationId: 'mob-note_blocks:upsert:b-1',
            action: 'upsert',
            changes: { noteId: 'missing', type: 'text', content: 'Orphan' },
            updatedAt: '2026-09-18T10:00:00.000Z',
          },
        ],
      });

      expect(result.success).toBe(false);
      expect(result.appliedMutationIds).toEqual(['mob-notes:upsert:n-1']);
      expect(result.rejected).toEqual([
        {
          mutationId: 'mob-note_blocks:upsert:b-1',
          id: 'b-1',
          entity: 'note_blocks',
          code: 'PARENT_NOT_FOUND',
          reason: 'Cannot upsert block b-1: parent note missing',
          retryable: true,
        },
      ]);
      expect(ablyService.publishInvalidation).toHaveBeenCalledWith(
        'user-1',
        ['notes'],
        undefined,
      );
    });
  });

  describe('pull', () => {
    it('should query with 2s overlap window (gte) and serialize interval reminder fields', async () => {
      const now = new Date();
      prisma.folder.findMany.mockResolvedValue([
        {
          id: 'f-1',
          name: 'Work',
          color: '#3b82f6',
          icon: 'folder',
          isLocked: false,
          pinCode: null,
          sortOrder: 0,
          createdAt: now,
          updatedAt: now,
          deletedAt: null,
        },
      ]);
      prisma.note.findMany.mockResolvedValue([
        {
          id: 'n-1',
          folderId: 'f-1',
          title: 'Meeting Notes',
          content: 'Important items',
          tags: ['work', 'meeting'],
          isPinned: false,
          isArchived: false,
          summary: null,
          createdAt: now,
          updatedAt: now,
          deletedAt: null,
        },
      ]);
      prisma.reminder.findMany.mockResolvedValue([
        {
          id: 'r-1',
          userId: 'user-1',
          noteId: 'n-1',
          title: 'Stretch',
          dueAt: now,
          repeat: 'interval',
          repeatInterval: 900,
          maxRepeats: 4,
          repeatCount: 2,
          isCompleted: false,
          notificationId: null,
          createdAt: now,
          updatedAt: now,
          deletedAt: null,
        },
      ]);

      const since = '2026-09-18T00:00:10.000Z';
      const result = await service.pull('user-1', since);

      expect(prisma.note.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            userId: 'user-1',
            updatedAt: { gte: new Date('2026-09-18T00:00:08.000Z') },
          },
          take: 150,
        }),
      );
      expect(result.serverTimestamp).toBeDefined();
      expect(result.folders).toHaveLength(1);
      expect(result.notes).toHaveLength(1);
      expect(result.reminders).toHaveLength(1);
      expect(result.reminders?.[0]).toMatchObject({
        id: 'r-1',
        repeat: 'interval',
        repeatInterval: 900,
        maxRepeats: 4,
        repeatCount: 2,
      });
    });
  });

  describe('createRealtimeAuth', () => {
    it('should delegate to ablyService', async () => {
      await service.createRealtimeAuth('user-1');
      expect(ablyService.createRealtimeAuth).toHaveBeenCalledWith('user-1');
    });
  });

  describe('APP_RELEASES', () => {
    it('is newest-first with unique versions and strictly decreasing builds', () => {
      expect(APP_RELEASES.length).toBeGreaterThan(0);
      expect(getLatestRelease()).toEqual(APP_RELEASES[0]);

      const versions = APP_RELEASES.map((release) => release.version);
      const builds = APP_RELEASES.map((release) => release.build);

      expect(new Set(versions).size).toBe(versions.length);
      expect(new Set(builds).size).toBe(builds.length);

      for (let i = 1; i < builds.length; i++) {
        expect(builds[i - 1]).toBeGreaterThan(builds[i]!);
      }
    });
  });

  describe('getAppUpdates', () => {
    it('defaults to no updates when no DB config exists for the platform', async () => {
      prisma.appReleaseConfig.findUnique.mockResolvedValue(null);

      const updateInfo = await service.getAppUpdates({ platform: 'android' });
      expect(updateInfo).toEqual({
        version: '0.0.0',
        build: 0,
        mandatory: false,
        title: '',
        description: '',
        url: STORE_URLS.android,
      });
    });

    it('returns the DB-configured active release independently per platform', async () => {
      const target = APP_RELEASES[1]!;
      prisma.appReleaseConfig.findUnique.mockImplementation(
        async ({ where }: { where: { platform: string } }) =>
          where.platform === 'android'
            ? {
                platform: 'android',
                activeVersion: target.version,
                minRequiredVersion: null,
                mandatory: false,
              }
            : null,
      );

      const androidUpdate = await service.getAppUpdates({
        platform: 'android',
        currentVersion: '1.0.0',
      });
      expect(androidUpdate.version).toBe(target.version);
      expect(androidUpdate.build).toBe(target.build);
      expect(androidUpdate.title).toBe(target.title);
      expect(androidUpdate.description).toBe(target.notes.join('\n• '));
      expect(androidUpdate.url).toBe(STORE_URLS.android);
      expect(androidUpdate.mandatory).toBe(false);

      const iosUpdate = await service.getAppUpdates({
        platform: 'ios',
        currentVersion: '1.0.0',
      });
      expect(iosUpdate.version).toBe('0.0.0');
      expect(iosUpdate.url).toBe(STORE_URLS.ios);
      expect(iosUpdate.mandatory).toBe(false);
    });

    it('marks mandatory true when currentVersion is older than DB minRequiredVersion', async () => {
      const latest = getLatestRelease();
      prisma.appReleaseConfig.findUnique.mockResolvedValue({
        platform: 'android',
        activeVersion: latest.version,
        minRequiredVersion: '2.0.0',
        mandatory: false,
      });

      const oldClient = await service.getAppUpdates({
        platform: 'android',
        currentVersion: '1.3.0',
      });
      expect(oldClient.mandatory).toBe(true);

      const compliantClient = await service.getAppUpdates({
        platform: 'android',
        currentVersion: '2.0.0',
      });
      expect(compliantClient.mandatory).toBe(false);
    });

    it('marks mandatory true when DB global mandatory flag is enabled', async () => {
      const latest = getLatestRelease();
      prisma.appReleaseConfig.findUnique.mockResolvedValue({
        platform: 'android',
        activeVersion: latest.version,
        minRequiredVersion: null,
        mandatory: true,
      });

      const updateInfo = await service.getAppUpdates({
        platform: 'android',
        currentVersion: latest.version,
      });
      expect(updateInfo.mandatory).toBe(true);
    });
  });

  describe('admin app releases', () => {
    it('returns all registry releases with default null configs for unconfigured platforms', async () => {
      prisma.appReleaseConfig.findMany.mockResolvedValue([]);
      const res = await service.getAdminAppReleases();

      expect(res.releases).toEqual(APP_RELEASES);
      expect(res.configs.android.activeVersion).toBeNull();
      expect(res.configs.android.storeUrl).toBe(STORE_URLS.android);
      expect(res.configs.ios.activeVersion).toBeNull();
      expect(res.configs.ios.storeUrl).toBe(STORE_URLS.ios);
    });

    it('rejects invalid platforms or unknown versions when updating config', async () => {
      await expect(
        service.updateAdminAppReleaseConfig('windows', {}, 'admin-1'),
      ).rejects.toThrow(BadRequestException);

      await expect(
        service.updateAdminAppReleaseConfig(
          'android',
          { activeVersion: '99.99.99' },
          'admin-1',
        ),
      ).rejects.toThrow(BadRequestException);
    });

    it('upserts valid platform release config in DB', async () => {
      const latest = getLatestRelease();
      const now = new Date();
      prisma.appReleaseConfig.upsert.mockResolvedValue({
        platform: 'android',
        activeVersion: latest.version,
        minRequiredVersion: '2.0.0',
        mandatory: false,
        updatedBy: 'admin-1',
        updatedAt: now,
      });

      const updated = await service.updateAdminAppReleaseConfig(
        'android',
        {
          activeVersion: latest.version,
          minRequiredVersion: '2.0.0',
          mandatory: false,
        },
        'admin-1',
      );

      expect(updated.activeVersion).toBe(latest.version);
      expect(updated.minRequiredVersion).toBe('2.0.0');
      expect(updated.updatedBy).toBe('admin-1');
    });
  });
});
