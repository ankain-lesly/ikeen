import { Test, TestingModule } from '@nestjs/testing';
import { UnprocessableEntityException } from '@nestjs/common';
import { SyncService } from './sync.service.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { AblyService } from '../ably/ably.service.js';
import { FoldersService } from '../folders/folders.service.js';
import { NotesService } from '../notes/notes.service.js';
import { RemindersService } from '../reminders/reminders.service.js';
import { EnvService } from '../../config/env.service.js';
import {
  APP_RELEASES,
  DEFAULT_STORE_URL,
  getLatestRelease,
} from './app-updates.registry.js';

describe('SyncService', () => {
  let service: SyncService;
  let prisma: any;
  let ablyService: any;
  let foldersService: any;
  let notesService: any;
  let remindersService: any;
  let env: {
    APP_MIN_REQUIRED_VERSION: string;
    APP_UPDATE_MANDATORY: boolean;
    APP_UPDATE_URL_ANDROID?: string;
    APP_UPDATE_URL_IOS?: string;
  };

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

    env = {
      APP_MIN_REQUIRED_VERSION: '1.2.0',
      APP_UPDATE_MANDATORY: false,
    };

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
    it('should return the latest registry release when no query is passed', () => {
      const latest = getLatestRelease();
      const updateInfo = service.getAppUpdates();

      expect(updateInfo.version).toBe(latest.version);
      expect(updateInfo.build).toBe(latest.build);
      expect(updateInfo.title).toBe(latest.title);
      expect(updateInfo.description).toBe(latest.notes.join('\n• '));
      expect(updateInfo.url).toBe(DEFAULT_STORE_URL);
      expect(updateInfo.mandatory).toBe(false);
    });

    it('should mark mandatory as true if currentVersion is older than minRequiredVersion', () => {
      env.APP_MIN_REQUIRED_VERSION = '1.2.0';
      const updateInfo = service.getAppUpdates({ currentVersion: '1.0.0' });
      expect(updateInfo.mandatory).toBe(true);
    });

    it('should mark mandatory as false if currentVersion satisfies minRequiredVersion and no global flag', () => {
      env.APP_MIN_REQUIRED_VERSION = '1.0.0';
      env.APP_UPDATE_MANDATORY = false;
      const updateInfo = service.getAppUpdates({ currentVersion: '1.0.0' });
      expect(updateInfo.mandatory).toBe(false);
    });

    it('should use platform-specific URL when provided', () => {
      env.APP_UPDATE_URL_ANDROID =
        'https://play.google.com/store/apps/details?id=com.ikeen';
      env.APP_UPDATE_URL_IOS = 'https://apps.apple.com/app/ikeen';

      const androidUpdate = service.getAppUpdates({ platform: 'android' });
      expect(androidUpdate.url).toBe(
        'https://play.google.com/store/apps/details?id=com.ikeen',
      );

      const iosUpdate = service.getAppUpdates({ platform: 'ios' });
      expect(iosUpdate.url).toBe('https://apps.apple.com/app/ikeen');
    });
  });
});
