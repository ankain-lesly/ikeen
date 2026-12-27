import { Test, TestingModule } from '@nestjs/testing';
import { NotFoundException } from '@nestjs/common';
import { RemindersService } from './reminders.service.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { AuditService } from '../audit/audit.service.js';

describe('RemindersService', () => {
  let service: RemindersService;
  let prisma: {
    reminder: Record<string, ReturnType<typeof vi.fn>>;
    note: Record<string, ReturnType<typeof vi.fn>>;
  };
  let auditService: {
    logEntityEvent: ReturnType<typeof vi.fn>;
    logEntityMutation: ReturnType<typeof vi.fn>;
  };

  beforeEach(async () => {
    prisma = {
      reminder: {
        findMany: vi.fn(),
        findFirst: vi.fn(),
        findUnique: vi.fn(),
        create: vi.fn(),
        update: vi.fn(),
      },
      note: {
        findFirst: vi.fn(),
      },
    };
    auditService = {
      logEntityEvent: vi.fn().mockResolvedValue(undefined),
      logEntityMutation: vi.fn().mockResolvedValue(undefined),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        RemindersService,
        { provide: PrismaService, useValue: prisma },
        { provide: AuditService, useValue: auditService },
      ],
    }).compile();

    service = module.get<RemindersService>(RemindersService);
  });

  describe('upsertWithLww', () => {
    it('should persist interval reminder fields, null out missing parent noteId, and log audit', async () => {
      prisma.reminder.findUnique.mockResolvedValue(null);
      prisma.note.findFirst.mockResolvedValue(null);
      prisma.reminder.create.mockResolvedValue({ id: 'r-1' });

      const res = await service.upsertWithLww(
        'u-1',
        {
          id: 'r-1',
          mutationId: 'mob-reminders:upsert:r-1',
          action: 'upsert',
          updatedAt: '2026-09-18T12:00:00.000Z',
          changes: {
            noteId: 'missing-note',
            title: 'Drink water',
            dueAt: '2026-09-18T13:00:00.000Z',
            repeat: 'interval',
            repeatInterval: 1800,
            maxRepeats: 5,
            repeatCount: 1,
          },
        },
        'dev-1',
      );

      expect(res.applied).toBe(true);
      expect(prisma.reminder.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            id: 'r-1',
            noteId: null,
            repeat: 'interval',
            repeatInterval: 1800,
            maxRepeats: 5,
            repeatCount: 1,
          }),
          select: { id: true },
        }),
      );
      expect(auditService.logEntityEvent).toHaveBeenCalledWith(
        expect.objectContaining({
          action: 'sync.reminder.created',
          resourceType: 'reminder',
          resourceId: 'r-1',
        }),
      );
    });

    it('should soft-delete and log WARN audit when action is delete', async () => {
      prisma.reminder.findUnique.mockResolvedValue({
        userId: 'u-1',
        noteId: 'n-1',
        repeatCount: 0,
        updatedAt: new Date('2026-09-18T10:00:00.000Z'),
        deletedAt: null,
      });
      prisma.reminder.update.mockResolvedValue({ id: 'r-1' });

      const res = await service.upsertWithLww('u-1', {
        id: 'r-1',
        mutationId: 'mob-reminders:delete:r-1',
        action: 'delete',
        updatedAt: '2026-09-18T12:00:00.000Z',
        changes: {},
      });

      expect(res.applied).toBe(true);
      expect(auditService.logEntityMutation).toHaveBeenCalledWith(
        expect.objectContaining({
          action: 'sync.reminder.deleted',
          severity: 'WARN',
          resourceId: 'r-1',
        }),
      );
    });
  });

  describe('setForNote', () => {
    it('creates a new reminder and logs audit with dynamic source', async () => {
      const dueAt = new Date('2026-12-05T09:00:00.000Z');
      prisma.note.findFirst.mockResolvedValue({ id: 'n-1', title: 'Standup' });
      prisma.reminder.findFirst.mockResolvedValue(null);
      prisma.reminder.create.mockResolvedValue({
        id: 'rem-1',
        noteId: 'n-1',
        title: 'Standup',
        dueAt,
        repeat: 'none',
        repeatInterval: null,
        maxRepeats: null,
        repeatCount: 0,
        isCompleted: false,
      });

      const res = await service.setForNote(
        'u-1',
        { noteId: 'n-1', dueAt },
        { source: 'agent', isSystem: true, conversationId: 'conv-1' },
      );

      expect(res.action).toBe('created');
      expect(auditService.logEntityEvent).toHaveBeenCalledWith(
        expect.objectContaining({
          action: 'agent.reminder.created',
          resourceType: 'reminder',
        }),
      );
    });

    it('creates a distinct reminder when dueAt differs from existing reminders on the same note', async () => {
      const dueAt = new Date('2026-12-30T17:00:00.000Z');
      prisma.note.findFirst.mockResolvedValue({
        id: 'n-1',
        title: 'Standup',
        blocks: [],
      });
      prisma.reminder.findFirst.mockResolvedValue(null);
      prisma.reminder.create.mockResolvedValue({
        id: 'rem-2',
        noteId: 'n-1',
        title: 'Afternoon check-in',
        dueAt,
        repeat: 'none',
        repeatInterval: null,
        maxRepeats: null,
        repeatCount: 0,
        isCompleted: false,
      });

      const res = await service.setForNote('u-1', {
        noteId: 'n-1',
        title: 'Afternoon check-in',
        dueAt,
      });

      expect(res.action).toBe('created');
      expect(prisma.reminder.findFirst).toHaveBeenCalledWith({
        where: {
          noteId: 'n-1',
          userId: 'u-1',
          deletedAt: null,
          isCompleted: false,
          dueAt,
        },
      });
      expect(prisma.reminder.create).toHaveBeenCalledTimes(1);
    });

    it('throws NotFoundException when note does not exist', async () => {
      prisma.note.findFirst.mockResolvedValue(null);

      await expect(
        service.setForNote('u-1', {
          noteId: 'missing',
          dueAt: new Date(),
        }),
      ).rejects.toThrow(NotFoundException);
    });
  });

  describe('softDelete', () => {
    it('cancels reminder and logs WARN audit', async () => {
      prisma.reminder.findFirst.mockResolvedValue({
        id: 'rem-1',
        noteId: 'n-1',
        title: 'Standup',
        note: { title: 'Standup' },
      });
      prisma.reminder.update.mockResolvedValue({ id: 'rem-1' });

      const res = await service.softDelete('u-1', 'rem-1', {
        source: 'mcp',
        isSystem: true,
      });

      expect(res).toEqual({ id: 'rem-1', deleted: true });
      expect(auditService.logEntityMutation).toHaveBeenCalledWith(
        expect.objectContaining({
          action: 'mcp.reminder.deleted',
          severity: 'WARN',
        }),
      );
    });
  });
});
