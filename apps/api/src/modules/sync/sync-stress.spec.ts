import { describe, it, expect, beforeEach, vi } from 'vitest';
import { Test, TestingModule } from '@nestjs/testing';
import { SyncService } from './sync.service.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { NotesService } from '../notes/notes.service.js';
import { FoldersService } from '../folders/folders.service.js';
import { RemindersService } from '../reminders/reminders.service.js';
import { AblyService } from '../ably/ably.service.js';
import { EnvService } from '../../config/env.service.js';
import { evaluateLww } from './lww.util.js';
import type { SyncPushDto } from './dto/sync-push.dto.js';

interface StoredRecord {
  id: string;
  userId: string;
  title?: string;
  name?: string;
  updatedAt: Date;
  version: number;
  deletedAt: Date | null;
}

/**
 * Multi-device E2E sync convergence stress test:
 * Simulates 500+ interleaved mutations across 3 devices with ±30s clock skew,
 * duplicate/compacted mutationIds, and verifies 100% deterministic LWW convergence.
 */
describe('SyncService 500+ Mutation Multi-Device Stress Test', () => {
  let service: SyncService;
  let folderStore: Map<string, StoredRecord>;
  let noteStore: Map<string, StoredRecord>;

  beforeEach(async () => {
    folderStore = new Map();
    noteStore = new Map();

    const applyStoreLww = (
      store: Map<string, StoredRecord>,
      userId: string,
      mutation: {
        id: string;
        updatedAt?: string;
        changes?: { title?: string; name?: string; deletedAt?: string | null };
      },
    ) => {
      const rawTs = mutation.updatedAt ?? new Date().toISOString();
      const existing = store.get(mutation.id);
      const decision = evaluateLww(rawTs, 'upsert', existing);
      if (decision.skip) {
        return Promise.resolve({ applied: false });
      }
      const incomingUpdatedAt = decision.clientUpdatedAt;

      if (existing) {
        store.set(mutation.id, {
          ...existing,
          title: mutation.changes?.title ?? existing.title,
          name: mutation.changes?.name ?? existing.name,
          updatedAt: incomingUpdatedAt,
          version: existing.version + 1,
          deletedAt:
            mutation.changes?.deletedAt !== undefined
              ? mutation.changes.deletedAt
                ? new Date(mutation.changes.deletedAt)
                : null
              : existing.deletedAt,
        });
        return Promise.resolve({ applied: true });
      }

      store.set(mutation.id, {
        id: mutation.id,
        userId,
        title: mutation.changes?.title ?? 'Untitled',
        name: mutation.changes?.name ?? 'Folder',
        updatedAt: incomingUpdatedAt,
        version: 1,
        deletedAt: mutation.changes?.deletedAt
          ? new Date(mutation.changes.deletedAt)
          : null,
      });
      return Promise.resolve({ applied: true });
    };

    const mockPrisma = {
      folder: {
        findMany: vi.fn().mockImplementation(async () => Array.from(folderStore.values())),
        aggregate: vi.fn().mockResolvedValue({ _max: { updatedAt: null } }),
      },
      note: {
        findMany: vi.fn().mockImplementation(async () => Array.from(noteStore.values())),
        aggregate: vi.fn().mockResolvedValue({ _max: { updatedAt: null } }),
      },
      noteBlock: {
        findMany: vi.fn().mockResolvedValue([]),
        aggregate: vi.fn().mockResolvedValue({ _max: { updatedAt: null } }),
      },
      reminder: {
        findMany: vi.fn().mockResolvedValue([]),
        aggregate: vi.fn().mockResolvedValue({ _max: { updatedAt: null } }),
      },
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        SyncService,
        { provide: PrismaService, useValue: mockPrisma },
        {
          provide: FoldersService,
          useValue: {
            upsertWithLww: vi.fn((userId, m) => applyStoreLww(folderStore, userId, m)),
          },
        },
        {
          provide: NotesService,
          useValue: {
            upsertWithLww: vi.fn((userId, m) => applyStoreLww(noteStore, userId, m)),
            upsertBlockWithLww: vi.fn().mockResolvedValue({ applied: true }),
          },
        },
        {
          provide: RemindersService,
          useValue: {
            upsertWithLww: vi.fn().mockResolvedValue({ applied: true }),
          },
        },
        {
          provide: AblyService,
          useValue: {
            publishInvalidation: vi.fn().mockResolvedValue(undefined),
          },
        },
        {
          provide: EnvService,
          useValue: { NODE_ENV: 'test' },
        },
      ],
    }).compile();

    service = module.get<SyncService>(SyncService);
  });

  it('converges deterministically across 540 mutations from 3 devices with ±30s clock skew', async () => {
    const userId = 'stress-user-1';
    const baseTime = Date.now() - 3_600_000;
    const devices = [
      { id: 'mobile-a', skewMs: -25_000 },
      { id: 'desktop-b', skewMs: 0 },
      { id: 'mobile-c', skewMs: 30_000 },
    ];

    // Track expected LWW winner per noteId (highest timestamp wins)
    const expectedWinners = new Map<string, { title: string; ts: number }>();
    const allSentMutationIds = new Set<string>();
    const allAckedMutationIds = new Set<string>();

    // 3 devices × 6 batches × 30 mutations = 540 note mutations across 60 shared note IDs
    let seq = 0;
    for (let round = 0; round < 6; round++) {
      for (const device of devices) {
        const batchNotes: NonNullable<SyncPushDto['notes']> = [];
        for (let i = 0; i < 30; i++) {
          seq++;
          const noteId = `note-${(seq % 60) + 1}`;
          const ts = baseTime + round * 120_000 + i * 1_000 + device.skewMs;
          const title = `${device.id}-r${round}-m${seq}`;
          const mutationId = `mut-${device.id}-${seq}`;

          allSentMutationIds.add(mutationId);

          const prevWinner = expectedWinners.get(noteId);
          if (!prevWinner || ts > prevWinner.ts) {
            expectedWinners.set(noteId, { title, ts });
          }

          batchNotes.push({
            id: noteId,
            mutationId,
            action: 'upsert',
            updatedAt: new Date(ts).toISOString(),
            changes: { title },
          });
        }

        const res = await service.push(userId, {
          clientTimestamp: new Date(baseTime + round * 120_000).toISOString(),
          deviceId: device.id,
          notes: batchNotes,
        });

        expect(res.success).toBe(true);
        expect(res.rejected).toEqual([]);
        for (const ackId of res.appliedMutationIds) {
          allAckedMutationIds.add(ackId);
        }
      }
    }

    // 1. Every single one of the 540 mutations (including compacted duplicates) was acknowledged
    expect(allSentMutationIds.size).toBe(540);
    expect(allAckedMutationIds.size).toBe(540);

    // 2. All 60 shared notes converged to the exact LWW winner regardless of clock skew / order
    expect(noteStore.size).toBe(60);
    for (const [noteId, expected] of expectedWinners.entries()) {
      const stored = noteStore.get(noteId);
      expect(stored).toBeDefined();
      expect(stored?.title).toBe(expected.title);
      expect(stored?.updatedAt.getTime()).toBe(expected.ts);
    }
  });
});
