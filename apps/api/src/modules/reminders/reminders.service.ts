import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import type { Prisma } from '../../generated/prisma/client.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { AuditService } from '../audit/audit.service.js';
import type { MutationContext } from '../audit/audit.types.js';
import { ReminderMutationDto } from '../sync/dto/sync-push.dto.js';
import { evaluateLww, type LwwUpsertResult } from '../sync/lww.util.js';
import { extractFirstNoteImageUrl } from '../notes/block-content.codec.js';

const REMINDER_AUDIT_FIELDS = [
  'title',
  'dueAt',
  'repeat',
  'repeatInterval',
  'maxRepeats',
  'isCompleted',
  'deletedAt',
];

@Injectable()
export class RemindersService {
  private readonly logger = new Logger(RemindersService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
  ) {}

  /**
   * Lists reminders for a user with optional filters.
   */
  async list(
    userId: string,
    params: {
      noteId?: string;
      includeCompleted?: boolean;
      upcomingOnly?: boolean;
      limit?: number;
    } = {},
  ) {
    const where: Prisma.ReminderWhereInput = {
      userId,
      deletedAt: null,
      ...(params.noteId ? { noteId: params.noteId } : {}),
      ...(params.includeCompleted ? {} : { isCompleted: false }),
      ...(params.upcomingOnly ? { dueAt: { gte: new Date() } } : {}),
    };

    return this.prisma.reminder.findMany({
      where,
      orderBy: { dueAt: 'asc' },
      take: params.limit ?? 20,
      include: {
        note: {
          select: {
            id: true,
            title: true,
          },
        },
      },
    });
  }

  /**
   * Creates or updates the active reminder for an owned note and logs audit.
   */
  async setForNote(
    userId: string,
    input: {
      reminderId?: string | null;
      noteId: string;
      title?: string;
      dueAt: Date;
      repeat?: string;
      repeatInterval?: number | null;
      maxRepeats?: number | null;
    },
    ctx?: MutationContext,
  ) {
    const note = await this.prisma.note.findFirst({
      where: { id: input.noteId, userId, deletedAt: null },
      select: {
        id: true,
        title: true,
        blocks: {
          where: { type: 'media', deletedAt: null },
          orderBy: { position: 'asc' },
          select: { type: true, content: true },
        },
      },
    });

    if (!note) {
      throw new NotFoundException(
        `Note with id "${input.noteId}" not found or does not belong to user.`,
      );
    }

    const noteImageUrl = extractFirstNoteImageUrl(note.blocks);

    // Only update when reminderId is explicitly supplied or an active reminder has the exact same timestamp
    const existing = input.reminderId
      ? await this.prisma.reminder.findFirst({
          where: { id: input.reminderId, userId, deletedAt: null },
        })
      : await this.prisma.reminder.findFirst({
          where: {
            noteId: note.id,
            userId,
            deletedAt: null,
            isCompleted: false,
            dueAt: input.dueAt,
          },
        });

    const now = new Date();
    const title = input.title?.trim() || note.title || 'Note Reminder';
    const repeat = input.repeat ?? 'none';
    const repeatInterval =
      repeat === 'interval' ? (input.repeatInterval ?? null) : null;
    const maxRepeats =
      repeat === 'interval' ? (input.maxRepeats ?? null) : null;

    const effectiveCtx: MutationContext = ctx ?? { source: 'web' };

    if (existing) {
      const updated = await this.prisma.reminder.update({
        where: { id: existing.id },
        data: {
          title,
          dueAt: input.dueAt,
          repeat: repeat as any,
          repeatInterval,
          maxRepeats,
          isCompleted: false,
          updatedAt: now,
        },
      });

      await this.auditService.logEntityMutation({
        userId,
        ctx: effectiveCtx,
        action: `${effectiveCtx.source}.reminder.updated`,
        resourceType: 'reminder',
        resourceId: updated.id,
        details:
          effectiveCtx.details ??
          `Updated reminder for note "${note.title}" to ${input.dueAt.toISOString()}`,
        oldState: existing as unknown as Record<string, unknown>,
        newState: {
          title,
          dueAt: input.dueAt,
          repeat,
          repeatInterval,
          maxRepeats,
          isCompleted: false,
        },
        fields: REMINDER_AUDIT_FIELDS,
        metadata: { noteId: note.id },
      });

      return {
        action: 'updated' as const,
        reminder: updated,
        noteTitle: note.title,
        noteImageUrl,
      };
    }

    const id = randomUUID();
    const created = await this.prisma.reminder.create({
      data: {
        id,
        userId,
        noteId: note.id,
        title,
        dueAt: input.dueAt,
        repeat: repeat as any,
        repeatInterval,
        maxRepeats,
        repeatCount: 0,
        isCompleted: false,
        createdAt: now,
        updatedAt: now,
      },
    });

    await this.auditService.logEntityEvent({
      userId,
      ctx: effectiveCtx,
      action: `${effectiveCtx.source}.reminder.created`,
      resourceType: 'reminder',
      resourceId: created.id,
      details:
        effectiveCtx.details ??
        `Created reminder for note "${note.title}" due at ${input.dueAt.toISOString()}`,
      metadata: { noteId: note.id, title, dueAt: input.dueAt.toISOString() },
    });

    return {
      action: 'created' as const,
      reminder: created,
      noteTitle: note.title,
      noteImageUrl,
    };
  }

  /**
   * Marks an owned reminder completed or pending and logs audit.
   */
  async setCompleted(
    userId: string,
    reminderId: string,
    isCompleted: boolean,
    ctx?: MutationContext,
  ) {
    const existing = await this.prisma.reminder.findFirst({
      where: { id: reminderId, userId, deletedAt: null },
      include: { note: { select: { title: true } } },
    });

    if (!existing) {
      throw new NotFoundException(
        `Reminder with id "${reminderId}" not found or does not belong to user.`,
      );
    }

    const updated = await this.prisma.reminder.update({
      where: { id: existing.id },
      data: {
        isCompleted,
        updatedAt: new Date(),
      },
    });

    const effectiveCtx: MutationContext = ctx ?? { source: 'web' };
    await this.auditService.logEntityMutation({
      userId,
      ctx: effectiveCtx,
      action: `${effectiveCtx.source}.reminder.updated`,
      resourceType: 'reminder',
      resourceId: updated.id,
      details:
        effectiveCtx.details ??
        `Marked reminder as ${isCompleted ? 'completed' : 'pending'} for note "${existing.note?.title ?? existing.title}"`,
      oldState: { isCompleted: existing.isCompleted },
      newState: { isCompleted },
      fields: ['isCompleted'],
      metadata: { noteId: existing.noteId },
    });

    return updated;
  }

  /**
   * Soft-deletes (cancels) an owned reminder and logs audit.
   */
  async softDelete(
    userId: string,
    reminderId: string,
    ctx?: MutationContext,
  ) {
    const existing = await this.prisma.reminder.findFirst({
      where: { id: reminderId, userId, deletedAt: null },
      include: { note: { select: { title: true } } },
    });

    if (!existing) {
      throw new NotFoundException(
        `Reminder with id "${reminderId}" not found or does not belong to user.`,
      );
    }

    const now = new Date();
    await this.prisma.reminder.update({
      where: { id: existing.id },
      data: {
        deletedAt: now,
        updatedAt: now,
      },
    });

    const effectiveCtx: MutationContext = ctx ?? { source: 'web' };
    await this.auditService.logEntityMutation({
      userId,
      ctx: effectiveCtx,
      action: `${effectiveCtx.source}.reminder.deleted`,
      resourceType: 'reminder',
      resourceId: existing.id,
      severity: effectiveCtx.severity ?? 'WARN',
      details:
        effectiveCtx.details ??
        `Cancelled reminder for note "${existing.note?.title ?? existing.title}"`,
      oldState: existing as unknown as Record<string, unknown>,
      newState: { deletedAt: now.toISOString() },
      fields: ['deletedAt'],
      metadata: { noteId: existing.noteId },
    });

    return { id: existing.id, deleted: true };
  }

  /**
   * Last-Write-Wins (LWW) upsert for reminders from multi-device Sync push.
   */
  async upsertWithLww(
    userId: string,
    r: ReminderMutationDto,
    deviceId?: string,
    prismaClient: Prisma.TransactionClient | PrismaService = this.prisma,
  ): Promise<LwwUpsertResult<'reminderId'>> {
    const existing = await prismaClient.reminder.findUnique({
      where: { id: r.id },
      select: {
        userId: true,
        noteId: true,
        dueAt: true,
        repeat: true,
        repeatInterval: true,
        maxRepeats: true,
        repeatCount: true,
        isCompleted: true,
        title: true,
        updatedAt: true,
        deletedAt: true,
      },
    });

    if (existing && existing.userId !== userId) {
      this.logger.warn(
        `LWW: Unauthorized reminder mutation attempt for ${r.id} by user ${userId}`,
      );
      return {
        applied: false,
        reminderId: r.id,
        rejected: {
          code: 'UNAUTHORIZED',
          reason: 'Unauthorized reminder mutation',
          retryable: false,
        },
      };
    }

    const { clientUpdatedAt, skip } = evaluateLww(
      r.updatedAt,
      r.action,
      existing,
    );
    if (skip) {
      this.logger.debug(
        `LWW: Skipping stale/duplicate reminder mutation for ${r.id} (client: ${r.updatedAt}, server: ${existing!.updatedAt.toISOString()})`,
      );
      return { applied: false, reminderId: r.id };
    }

    const nextVersion = Math.max(
      (existing?.repeatCount ?? 0) + 1,
      r.version ?? 1,
    );
    const syncCtx: MutationContext = {
      source: 'sync',
      isSystem: true,
      deviceId,
      mutationId: r.mutationId,
    };

    const isDelete = r.action === 'delete';

    if (isDelete) {
      if (!existing) {
        return { applied: false, reminderId: r.id };
      }
      const deletedAt = new Date();
      await prismaClient.reminder.update({
        where: { id: r.id },
        data: { deletedAt },
        select: { id: true },
      });

      await this.auditService.logEntityMutation({
        userId,
        ctx: syncCtx,
        action: 'sync.reminder.deleted',
        resourceType: 'reminder',
        resourceId: r.id,
        severity: 'WARN',
        oldState: existing as unknown as Record<string, unknown>,
        newState: { deletedAt: deletedAt.toISOString() },
        fields: ['deletedAt'],
        metadata: {
          noteId: existing.noteId,
          version: nextVersion,
        },
      });

      return { applied: true, reminderId: r.id };
    }

    // Only query parent note when noteId is explicitly provided and changed (or on create)
    let validatedNoteId: string | null | undefined = undefined;
    if (r.changes?.noteId !== undefined) {
      if (r.changes.noteId === null) {
        validatedNoteId = null;
      } else if (existing && r.changes.noteId === existing.noteId) {
        validatedNoteId = existing.noteId;
      } else {
        const parentNote = await prismaClient.note.findFirst({
          where: { id: r.changes.noteId, userId },
          select: { id: true },
        });
        validatedNoteId = parentNote ? r.changes.noteId : null;
      }
    }

    const dueAt = r.changes?.dueAt
      ? new Date(r.changes.dueAt)
      : (existing?.dueAt ?? new Date());

    if (existing) {
      await prismaClient.reminder.update({
        where: { id: r.id },
        data: {
          noteId: validatedNoteId,
          title: r.changes?.title,
          dueAt: r.changes?.dueAt ? new Date(r.changes.dueAt) : undefined,
          repeat: r.changes?.repeat as any,
          repeatInterval: r.changes?.repeatInterval,
          maxRepeats: r.changes?.maxRepeats,
          repeatCount: r.changes?.repeatCount,
          isCompleted: r.changes?.isCompleted,
          notificationId: r.changes?.notificationId,
          deletedAt:
            r.changes?.deletedAt !== undefined
              ? r.changes.deletedAt
                ? new Date(r.changes.deletedAt)
                : null
              : undefined,
        },
        select: { id: true },
      });

      await this.auditService.logEntityMutation({
        userId,
        ctx: syncCtx,
        action: 'sync.reminder.updated',
        resourceType: 'reminder',
        resourceId: r.id,
        oldState: existing as unknown as Record<string, unknown>,
        newState: { ...r.changes },
        fields: REMINDER_AUDIT_FIELDS,
        metadata: {
          noteId: validatedNoteId,
          version: nextVersion,
        },
      });
    } else {
      await prismaClient.reminder.create({
        data: {
          id: r.id,
          userId,
          noteId: validatedNoteId ?? null,
          title: r.changes?.title ?? '',
          dueAt,
          repeat: (r.changes?.repeat as any) ?? 'none',
          repeatInterval: r.changes?.repeatInterval ?? null,
          maxRepeats: r.changes?.maxRepeats ?? null,
          repeatCount: r.changes?.repeatCount ?? 0,
          isCompleted: r.changes?.isCompleted ?? false,
          notificationId: r.changes?.notificationId ?? null,
          createdAt: r.changes?.createdAt
            ? new Date(r.changes.createdAt)
            : clientUpdatedAt,
          deletedAt: r.changes?.deletedAt ? new Date(r.changes.deletedAt) : null,
        },
        select: { id: true },
      });

      await this.auditService.logEntityEvent({
        userId,
        ctx: syncCtx,
        action: 'sync.reminder.created',
        resourceType: 'reminder',
        resourceId: r.id,
        metadata: {
          noteId: validatedNoteId ?? null,
          version: nextVersion,
        },
      });
    }

    return { applied: true, reminderId: r.id };
  }
}
