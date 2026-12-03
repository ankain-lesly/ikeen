import { Test } from '@nestjs/testing';
import { AuditService } from './audit.service.js';
import { PrismaService } from '../../prisma/prisma.service.js';

describe('AuditService', () => {
  it('inserts a successful audit row', async () => {
    const create = vi.fn().mockResolvedValue({ id: 'audit-1' });
    const module = await Test.createTestingModule({
      providers: [
        AuditService,
        { provide: PrismaService, useValue: { auditLog: { create } } },
      ],
    }).compile();

    const service = module.get(AuditService);
    await service.log({
      userId: 'user-1',
      action: 'agent.createNote',
      details: 'Created note',
      resourceType: 'note',
      resourceId: 'note-1',
      isSystem: true,
      metadata: { source: 'ikeen-agent', conversationId: 'conv-1' },
    });

    expect(create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        userId: 'user-1',
        action: 'agent.createNote',
        severity: 'INFO',
        resourceType: 'note',
        resourceId: 'note-1',
        details: 'Created note',
        isSystem: true,
        success: true,
      }),
    });
  });

  it('swallows create failures without throwing', async () => {
    const create = vi.fn().mockRejectedValue(new Error('db down'));
    const module = await Test.createTestingModule({
      providers: [
        AuditService,
        { provide: PrismaService, useValue: { auditLog: { create } } },
      ],
    }).compile();

    const service = module.get(AuditService);
    await expect(
      service.log({ action: 'agent.createNote', details: 'Created note' }),
    ).resolves.toBeUndefined();
  });

  describe('trackChanges', () => {
    let service: AuditService;

    beforeEach(async () => {
      const module = await Test.createTestingModule({
        providers: [
          AuditService,
          { provide: PrismaService, useValue: { auditLog: { create: vi.fn() } } },
        ],
      }).compile();
      service = module.get(AuditService);
    });

    it('tracks newly created fields and explicit nullifications while skipping omitted fields', () => {
      const changes = service.trackChanges<Record<string, unknown>>(
        { title: 'Old', summary: 'Keep me', folderId: 'f-1' },
        { title: 'New', folderId: null, isPinned: true },
        ['title', 'summary', 'folderId', 'isPinned'],
      );

      expect(changes).toEqual({
        title: { old: 'Old', new: 'New' },
        folderId: { old: 'f-1', new: null },
        isPinned: { old: null, new: true },
      });
    });

    it('uses structural equality for arrays/objects and normalizes Date vs ISO strings', () => {
      const dueDate = new Date('2026-11-30T10:00:00.000Z');
      const changes = service.trackChanges<Record<string, unknown>>(
        {
          tags: ['work', 'urgent'],
          content: { text: 'same' },
          dueAt: dueDate,
        },
        {
          tags: ['work', 'urgent'],
          content: { text: 'same' },
          dueAt: '2026-11-30T10:00:00.000Z',
        },
        ['tags', 'content', 'dueAt'],
      );

      expect(changes).toEqual({});
    });
    it('skips mixed empty values (null vs "", [], {}) while keeping falsy primitives (false, 0)', () => {
      const changes = service.trackChanges<Record<string, unknown>>(
        { title: null, tags: undefined, content: {}, isPinned: true, position: 1 },
        { title: '   ', tags: [], content: null, isPinned: false, position: 0 },
        ['title', 'tags', 'content', 'isPinned', 'position'],
      );

      expect(changes).toEqual({
        isPinned: { old: true, new: false },
        position: { old: 1, new: 0 },
      });
    });
  });

  describe('logEntityEvent', () => {
    it('logs a lightweight creation event without computing changes', async () => {
      const create = vi.fn().mockResolvedValue({ id: 'audit-event-1' });
      const module = await Test.createTestingModule({
        providers: [
          AuditService,
          { provide: PrismaService, useValue: { auditLog: { create } } },
        ],
      }).compile();

      const service = module.get(AuditService);
      await service.logEntityEvent({
        userId: 'user-1',
        ctx: { source: 'agent', conversationId: 'conv-1' },
        action: 'agent.note.created',
        resourceType: 'note',
        resourceId: 'note-1',
        metadata: { version: 1 },
      });

      expect(create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          userId: 'user-1',
          action: 'agent.note.created',
          severity: 'INFO',
          resourceType: 'note',
          resourceId: 'note-1',
          changes: undefined,
          isSystem: true,
          metadata: expect.objectContaining({
            source: 'agent',
            conversationId: 'conv-1',
            version: 1,
          }),
        }),
      });
    });
  });

  describe('logEntityMutation', () => {
    it('computes diffs and persists dynamic source, severity, details, and metadata', async () => {
      const create = vi.fn().mockResolvedValue({ id: 'audit-2' });
      const module = await Test.createTestingModule({
        providers: [
          AuditService,
          { provide: PrismaService, useValue: { auditLog: { create } } },
        ],
      }).compile();

      const service = module.get(AuditService);
      await service.logEntityMutation({
        userId: 'user-1',
        ctx: {
          source: 'agent',
          severity: 'WARN',
          conversationId: 'conv-42',
          details: 'Replaced note content',
        },
        action: 'agent.note.updated',
        resourceType: 'note',
        resourceId: 'note-1',
        oldState: { title: 'Old', version: 1 },
        newState: { title: 'New' },
        fields: ['title'],
        metadata: { version: 2 },
      });

      expect(create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          userId: 'user-1',
          action: 'agent.note.updated',
          severity: 'WARN',
          resourceType: 'note',
          resourceId: 'note-1',
          details: 'Replaced note content',
          isSystem: true,
          changes: { title: { old: 'Old', new: 'New' } },
          metadata: expect.objectContaining({
            source: 'agent',
            conversationId: 'conv-42',
            version: 2,
          }),
        }),
      });
    });

    it('skips persisting an audit row when no tracked fields changed', async () => {
      const create = vi.fn().mockResolvedValue({ id: 'audit-noop' });
      const module = await Test.createTestingModule({
        providers: [
          AuditService,
          { provide: PrismaService, useValue: { auditLog: { create } } },
        ],
      }).compile();

      const service = module.get(AuditService);
      await service.logEntityMutation({
        userId: 'user-1',
        ctx: { source: 'sync' },
        action: 'sync.note.updated',
        resourceType: 'note',
        resourceId: 'note-1',
        oldState: { title: 'Same', isPinned: false },
        newState: { title: 'Same', isPinned: false },
        fields: ['title', 'isPinned'],
      });

      expect(create).not.toHaveBeenCalled();
    });
  });

  describe('getLogs', () => {
    it('applies typed resourceId, source, and date range filters', async () => {
      const findMany = vi.fn().mockResolvedValue([]);
      const count = vi.fn().mockResolvedValue(0);
      const module = await Test.createTestingModule({
        providers: [
          AuditService,
          { provide: PrismaService, useValue: { auditLog: { findMany, count } } },
        ],
      }).compile();

      const service = module.get(AuditService);
      await service.getLogs({
        resourceType: 'note',
        resourceId: 'note-1',
        source: 'mcp',
        from: '2026-12-01T00:00:00.000Z',
        to: '2026-12-03T00:00:00.000Z',
      });

      expect(findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            resourceType: 'note',
            resourceId: 'note-1',
            metadata: { path: ['source'], equals: 'mcp' },
            createdAt: {
              gte: new Date('2026-12-01T00:00:00.000Z'),
              lte: new Date('2026-12-03T00:00:00.000Z'),
            },
          }),
        }),
      );
    });

    it('includes note_block logs matching metadata.noteId when includeBlocks is true', async () => {
      const findMany = vi.fn().mockResolvedValue([]);
      const count = vi.fn().mockResolvedValue(0);
      const module = await Test.createTestingModule({
        providers: [
          AuditService,
          { provide: PrismaService, useValue: { auditLog: { findMany, count } } },
        ],
      }).compile();

      const service = module.get(AuditService);
      await service.getLogs({
        resourceType: 'note',
        resourceId: 'note-42',
        includeBlocks: true,
      });

      expect(findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            AND: [
              {
                OR: [
                  { resourceType: 'note', resourceId: 'note-42' },
                  {
                    resourceType: 'note_block',
                    metadata: { path: ['noteId'], equals: 'note-42' },
                  },
                ],
              },
            ],
          }),
        }),
      );
    });
  });

  describe('pruneLogs', () => {
    it('enforces a 7-day minimum floor, deletes older rows, and logs a WARN event', async () => {
      const deleteMany = vi.fn().mockResolvedValue({ count: 42 });
      const create = vi.fn().mockResolvedValue({ id: 'audit-prune-1' });
      const module = await Test.createTestingModule({
        providers: [
          AuditService,
          {
            provide: PrismaService,
            useValue: { auditLog: { deleteMany, create } },
          },
        ],
      }).compile();

      const service = module.get(AuditService);
      const result = await service.pruneLogs({
        olderThanDays: 2,
        actorUserId: 'admin-1',
      });

      expect(result.olderThanDays).toBe(7);
      expect(result.deletedCount).toBe(42);
      expect(deleteMany).toHaveBeenCalledWith({
        where: { createdAt: { lt: expect.any(Date) } },
      });
      expect(create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          userId: 'admin-1',
          action: 'web.audit_log.pruned',
          severity: 'WARN',
          resourceType: 'audit_log',
          resourceId: 'retention',
          metadata: expect.objectContaining({
            olderThanDays: 7,
            deletedCount: 42,
          }),
        }),
      });
    });
  });
});
