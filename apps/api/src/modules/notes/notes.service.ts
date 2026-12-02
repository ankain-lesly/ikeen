import {
  Injectable,
  Logger,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import type { NoteBlock, NoteMutationPayload } from '@repo/types';
import type { Prisma } from '../../generated/prisma/client.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { CreateNoteDto } from './dto/create-note.dto.js';
import { UpdateNoteDto } from './dto/update-note.dto.js';
import { ListNotesQueryDto } from './dto/list-notes-query.dto.js';
import { UpsertBlockDto } from './dto/upsert-block.dto.js';
import {
  BlockMutationDto,
  ReminderMutationDto,
} from '../sync/dto/sync-push.dto.js';
import { evaluateLww, type LwwUpsertResult } from '../sync/lww.util.js';
import {
  packServerBlockContent,
  unpackServerNoteBlock,
} from './block-content.codec.js';
import { AuditService } from '../audit/audit.service.js';

export type NoteSyncData = NoteMutationPayload;

@Injectable()
export class NotesService {
  private readonly logger = new Logger(NotesService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
  ) {}

  /**
   * Retrieves all active (non-deleted) notes for a user with optional filters.
   * Excludes archived notes by default unless `includeArchived` or `archivedOnly` is true.
   */
  async findAll(userId: string, query?: ListNotesQueryDto | string) {
    const filters: ListNotesQueryDto =
      typeof query === 'string' ? { folderId: query } : (query ?? {});

    const where: Prisma.NoteWhereInput = {
      userId,
      deletedAt: null,
      ...(filters.folderId !== undefined && { folderId: filters.folderId }),
      ...(filters.pinnedOnly && { isPinned: true }),
      ...(filters.archivedOnly
        ? { isArchived: true }
        : !filters.includeArchived
          ? { isArchived: false }
          : {}),
    };

    const notes = await this.prisma.note.findMany({
      where,
      orderBy: [{ isPinned: 'desc' }, { updatedAt: 'desc' }],
      ...(filters.offset !== undefined && { skip: filters.offset }),
      ...(filters.limit !== undefined && { take: filters.limit }),
      include: {
        blocks: {
          where: { deletedAt: null, type: 'media' },
          orderBy: { position: 'asc' },
          take: 1,
        },
      },
    });

    return notes.map(({ blocks, ...note }) => {
      let coverImageUrl: string | null = null;
      const firstMediaBlock = blocks?.[0];
      if (firstMediaBlock) {
        const unpacked = unpackServerNoteBlock(firstMediaBlock);
        if (unpacked.type === 'media') {
          const firstImage = unpacked.content.find(
            (item) =>
              item.mediaType === 'image' &&
              typeof item.url === 'string' &&
              item.url.length > 0,
          );
          coverImageUrl = firstImage?.url ?? null;
        }
      }
      return {
        ...note,
        coverImageUrl,
      };
    });
  }

  /**
   * Finds a single active note by ID, including unpacked active blocks ordered by position.
   */
  async findOne(userId: string, id: string) {
    const note = await this.prisma.note.findFirst({
      where: { id, userId, deletedAt: null },
      include: {
        blocks: {
          where: { deletedAt: null },
          orderBy: { position: 'asc' },
        },
      },
    });
    if (!note) {
      throw new NotFoundException(`Note with id "${id}" not found.`);
    }

    const { blocks, ...rest } = note;
    return {
      ...rest,
      blocks: (blocks ?? []).map((b) => unpackServerNoteBlock(b)),
    };
  }

  /**
   * Creates a new note.
   */
  async create(userId: string, dto: CreateNoteDto) {
    if (dto.folderId) {
      const folderExists = await this.prisma.folder.findFirst({
        where: { id: dto.folderId, userId },
      });
      if (!folderExists) {
        dto.folderId = null;
      }
    }

    return this.prisma.note.create({
      data: {
        ...(dto.id && { id: dto.id }),
        userId,
        folderId: dto.folderId ?? null,
        title: dto.title,
        content: dto.content ?? '',
        tags: dto.tags ?? [],
        isPinned: dto.isPinned ?? false,
        isArchived: dto.isArchived ?? false,
        summary: dto.summary ?? null,
        version: 1,
      },
    });
  }

  /**
   * Updates an existing note with version incrementing.
   */
  async update(userId: string, id: string, dto: UpdateNoteDto) {
    await this.findOne(userId, id);

    if (dto.folderId !== undefined && dto.folderId !== null) {
      const folderExists = await this.prisma.folder.findFirst({
        where: { id: dto.folderId, userId },
      });
      if (!folderExists) {
        dto.folderId = null;
      }
    }

    return this.prisma.note.update({
      where: { id },
      data: {
        ...(dto.folderId !== undefined && { folderId: dto.folderId }),
        ...(dto.title !== undefined && { title: dto.title }),
        ...(dto.content !== undefined && { content: dto.content }),
        ...(dto.tags !== undefined && { tags: dto.tags }),
        ...(dto.isPinned !== undefined && { isPinned: dto.isPinned }),
        ...(dto.isArchived !== undefined && { isArchived: dto.isArchived }),
        ...(dto.summary !== undefined && { summary: dto.summary }),
        version: { increment: 1 },
      },
    });
  }

  /**
   * Soft deletes a note by stamping deletedAt.
   */
  async softDelete(userId: string, id: string) {
    await this.findOne(userId, id);

    return this.prisma.note.update({
      where: { id },
      data: { deletedAt: new Date(), version: { increment: 1 } },
    });
  }

  /**
   * Lists soft-deleted notes in the user's trash, newest deletions first.
   */
  async findTrashed(userId: string) {
    return this.prisma.note.findMany({
      where: {
        userId,
        deletedAt: { not: null },
      },
      orderBy: { deletedAt: 'desc' },
    });
  }

  /**
   * Restores a soft-deleted note back to active workspace.
   */
  async restore(userId: string, id: string) {
    const existing = await this.prisma.note.findFirst({
      where: { id, userId, deletedAt: { not: null } },
    });
    if (!existing) {
      throw new NotFoundException(`Trashed note with id "${id}" not found.`);
    }

    return this.prisma.note.update({
      where: { id },
      data: {
        deletedAt: null,
        version: { increment: 1 },
      },
    });
  }

  /**
   * Permanently deletes an owned note (cascades note_blocks & reminders).
   */
  async permanentDelete(userId: string, id: string) {
    const existing = await this.prisma.note.findFirst({
      where: { id, userId },
    });
    if (!existing) {
      throw new NotFoundException(`Note with id "${id}" not found.`);
    }

    await this.prisma.note.delete({ where: { id } });
    return { id, deleted: true };
  }

  /**
   * Upserts a single NoteBlock for an owned note using the canonical block codec.
   * Bumps parent note.updatedAt so list ordering stays accurate across devices.
   */
  async upsertBlock(
    userId: string,
    noteId: string,
    blockId: string,
    dto: UpsertBlockDto,
  ): Promise<NoteBlock> {
    const parentNote = await this.prisma.note.findFirst({
      where: { id: noteId, userId, deletedAt: null },
    });
    if (!parentNote) {
      throw new NotFoundException(`Note with id "${noteId}" not found.`);
    }

    const existing = await this.prisma.noteBlock.findUnique({
      where: { id: blockId },
    });
    if (existing && existing.noteId !== noteId) {
      throw new NotFoundException(
        `Block "${blockId}" does not belong to note "${noteId}".`,
      );
    }

    const packedContent = packServerBlockContent(
      dto.type,
      dto,
      existing?.content,
    );
    const now = new Date();

    let resolvedPosition = dto.position ?? existing?.position;
    if (resolvedPosition === undefined) {
      const activeCount = await this.prisma.noteBlock.count({
        where: { noteId, deletedAt: null },
      });
      resolvedPosition = activeCount;
    }

    const saved = existing
      ? await this.prisma.noteBlock.update({
          where: { id: blockId },
          data: {
            type: dto.type,
            position: resolvedPosition,
            content: packedContent as unknown as Prisma.InputJsonValue,
            deletedAt: null,
            version: { increment: 1 },
            updatedAt: now,
          },
        })
      : await this.prisma.noteBlock.create({
          data: {
            id: blockId,
            noteId,
            type: dto.type,
            position: resolvedPosition,
            content: packedContent as unknown as Prisma.InputJsonValue,
            version: 1,
            createdAt: now,
            updatedAt: now,
            deletedAt: null,
          },
        });

    await this.prisma.note.update({
      where: { id: noteId },
      data: { updatedAt: now },
    });

    return unpackServerNoteBlock(saved);
  }

  /**
   * Soft-deletes a single NoteBlock using a tombstone so delta-pull propagates to mobile/desktop.
   */
  async softDeleteBlock(
    userId: string,
    noteId: string,
    blockId: string,
  ): Promise<{ id: string; noteId: string; deletedAt: string }> {
    const parentNote = await this.prisma.note.findFirst({
      where: { id: noteId, userId, deletedAt: null },
    });
    if (!parentNote) {
      throw new NotFoundException(`Note with id "${noteId}" not found.`);
    }

    const existing = await this.prisma.noteBlock.findFirst({
      where: { id: blockId, noteId, deletedAt: null },
    });
    if (!existing) {
      throw new NotFoundException(
        `Block "${blockId}" not found in note "${noteId}".`,
      );
    }

    const now = new Date();
    await this.prisma.noteBlock.update({
      where: { id: blockId },
      data: {
        deletedAt: now,
        version: { increment: 1 },
        updatedAt: now,
      },
    });

    await this.prisma.note.update({
      where: { id: noteId },
      data: { updatedAt: now },
    });

    return {
      id: blockId,
      noteId,
      deletedAt: now.toISOString(),
    };
  }

  /**
   * Reorders active blocks for an owned note in a single transaction.
   */
  async reorderBlocks(
    userId: string,
    noteId: string,
    blockIds: string[],
  ): Promise<NoteBlock[]> {
    const parentNote = await this.prisma.note.findFirst({
      where: { id: noteId, userId, deletedAt: null },
    });
    if (!parentNote) {
      throw new NotFoundException(`Note with id "${noteId}" not found.`);
    }

    const activeBlocks = await this.prisma.noteBlock.findMany({
      where: { noteId, deletedAt: null },
      orderBy: { position: 'asc' },
    });
    const activeById = new Map(activeBlocks.map((b) => [b.id, b]));
    const now = new Date();

    const orderedIds = [
      ...blockIds.filter((id) => activeById.has(id)),
      ...activeBlocks.map((b) => b.id).filter((id) => !blockIds.includes(id)),
    ];

    const updates = orderedIds
      .map((id, index) => {
        const current = activeById.get(id);
        if (!current || current.position === index) return null;
        return this.prisma.noteBlock.update({
          where: { id },
          data: {
            position: index,
            version: { increment: 1 },
            updatedAt: now,
          },
        });
      })
      .filter((op): op is NonNullable<typeof op> => op !== null);

    if (updates.length > 0) {
      await this.prisma.$transaction([
        ...updates,
        this.prisma.note.update({
          where: { id: noteId },
          data: { updatedAt: now },
        }),
      ]);
    }

    const refreshed = await this.prisma.noteBlock.findMany({
      where: { noteId, deletedAt: null },
      orderBy: { position: 'asc' },
    });

    return refreshed.map((b) => unpackServerNoteBlock(b));
  }

  /**
   * Reusable Last-Write-Wins (LWW) upsert for notes with partial patching and versioning.
   * Strictly reads entity properties from `n.changes`.
   */
  async upsertWithLww(
    userId: string,
    n: NoteMutationPayload,
    deviceId?: string,
    prismaClient: Prisma.TransactionClient | PrismaService = this.prisma,
  ): Promise<LwwUpsertResult<'noteId'>> {
    const existing = await prismaClient.note.findUnique({
      where: { id: n.id },
      select: {
        userId: true,
        title: true,
        content: true,
        isPinned: true,
        isArchived: true,
        folderId: true,
        tags: true,
        summary: true,
        version: true,
        updatedAt: true,
        deletedAt: true,
      },
    });

    if (existing && existing.userId !== userId) {
      this.logger.warn(
        `LWW: Unauthorized note mutation attempt for ${n.id} by user ${userId}`,
      );
      return {
        applied: false,
        noteId: n.id,
        rejected: {
          code: 'UNAUTHORIZED',
          reason: 'Unauthorized note mutation',
          retryable: false,
        },
      };
    }

    const { clientUpdatedAt, skip } = evaluateLww(
      n.updatedAt,
      n.action,
      existing,
    );
    if (skip) {
      this.logger.debug(
        `LWW: Skipping stale/duplicate note mutation for ${n.id} (client: ${n.updatedAt}, server: ${existing!.updatedAt.toISOString()})`,
      );
      return { applied: false, noteId: n.id };
    }

    const nextVersion = Math.max((existing?.version ?? 0) + 1, n.version ?? 1);

    // Validate folder ownership if folderId is changed or created
    const targetFolderId = n.changes.folderId;
    let validatedFolderId: string | null | undefined = undefined;

    if (targetFolderId !== undefined) {
      if (targetFolderId === null) {
        validatedFolderId = null;
      } else {
        const folderExists = await prismaClient.folder.findFirst({
          where: { id: targetFolderId, userId },
          select: { id: true },
        });
        validatedFolderId = folderExists ? targetFolderId : null;
      }
    }

    if (existing) {
      const patchData: Prisma.NoteUncheckedUpdateInput = {
        version: nextVersion,
      };

      if (validatedFolderId !== undefined)
        patchData.folderId = validatedFolderId;

      if (n.changes.title !== undefined) patchData.title = n.changes.title;
      if (n.changes.content !== undefined)
        patchData.content = n.changes.content;
      if (n.changes.tags !== undefined)
        patchData.tags = Array.isArray(n.changes.tags) ? n.changes.tags : [];
      if (n.changes.isPinned !== undefined)
        patchData.isPinned = n.changes.isPinned;
      if (n.changes.isArchived !== undefined)
        patchData.isArchived = n.changes.isArchived;
      if (n.changes.summary !== undefined)
        patchData.summary = n.changes.summary;
      if (n.changes.deletedAt !== undefined) {
        patchData.deletedAt = n.changes.deletedAt
          ? new Date(n.changes.deletedAt)
          : null;
      }
      if (n.changes.createdAt !== undefined) {
        patchData.createdAt = n.changes.createdAt
          ? new Date(n.changes.createdAt)
          : undefined;
      }

      await prismaClient.note.update({
        where: { id: n.id },
        data: patchData,
        select: { id: true },
      });
    } else {
      const tagsArray = Array.isArray(n.changes?.tags) ? n.changes.tags : [];

      await prismaClient.note.create({
        data: {
          id: n.id,
          userId,
          folderId: validatedFolderId ?? null,
          title: n.changes.title ?? '',
          content: n.changes.content ?? '',
          tags: tagsArray,
          isPinned: n.changes.isPinned ?? false,
          isArchived: n.changes.isArchived ?? false,
          summary: n.changes.summary ?? null,
          version: nextVersion,
          createdAt: n.changes.createdAt
            ? new Date(n.changes.createdAt)
            : clientUpdatedAt,
          deletedAt: n.changes.deletedAt ? new Date(n.changes.deletedAt) : null,
        },
        select: { id: true },
      });
    }

    // Log sync mutation to unified audit log
    await this.logSyncAudit({
      userId,
      action: `sync.note.${n.action}`,
      resourceType: 'note',
      resourceId: n.id,
      oldState: existing || {},
      newState: {
        ...n.changes,
        ...(validatedFolderId !== undefined
          ? { folderId: validatedFolderId }
          : {}),
      },
      fields: [
        'title',
        'content',
        'isPinned',
        'isArchived',
        'folderId',
        'tags',
        'summary',
      ],
      metadata: {
        mutationId: n.mutationId,
        version: nextVersion,
        deviceId,
      },
    });

    this.logger.debug(
      `[LWW:Note:Applied] id=${n.id} action=${n.action} version=${nextVersion} isExisting=${!!existing}`,
    );

    return { applied: true, noteId: n.id };
  }

  /**
   * Reusable Last-Write-Wins (LWW) upsert for note blocks with partial patching and versioning.
   */
  async upsertBlockWithLww(
    userId: string,
    b: BlockMutationDto,
    deviceId?: string,
    prismaClient: Prisma.TransactionClient | PrismaService = this.prisma,
  ): Promise<LwwUpsertResult<'blockId'>> {
    const existing = await prismaClient.noteBlock.findUnique({
      where: { id: b.id },
      select: {
        noteId: true,
        type: true,
        position: true,
        content: true,
        version: true,
        updatedAt: true,
        deletedAt: true,
        note: { select: { userId: true } },
      },
    });

    if (existing?.note && existing.note.userId !== userId) {
      this.logger.warn(
        `LWW: Unauthorized note block mutation attempt for ${b.id} by user ${userId}`,
      );
      return {
        applied: false,
        blockId: b.id,
        rejected: {
          code: 'UNAUTHORIZED',
          reason: 'Unauthorized note block mutation',
          retryable: false,
        },
      };
    }

    const { clientUpdatedAt, skip } = evaluateLww(
      b.updatedAt,
      b.action,
      existing,
    );
    if (skip) {
      this.logger.debug(
        `LWW: Skipping stale/duplicate note block mutation for ${b.id} (client: ${b.updatedAt}, server: ${existing!.updatedAt.toISOString()})`,
      );
      return { applied: false, blockId: b.id };
    }

    const nextVersion = Math.max((existing?.version ?? 0) + 1, b.version ?? 1);

    const isDelete = b.action === 'delete';

    // Handle block deletion (ownership already verified via existing.note.userId)
    if (isDelete) {
      if (!existing) {
        return { applied: false, blockId: b.id };
      }

      // Soft-delete using tombstone so delta-pull propagates deletion to other devices
      await prismaClient.noteBlock.update({
        where: { id: b.id },
        data: {
          deletedAt: new Date(),
          version: nextVersion,
        },
        select: { id: true },
      });

      this.logger.debug(
        `[LWW:NoteBlock:Tombstone] id=${b.id} noteId=${existing.noteId}`,
      );

      // Log sync mutation to unified audit log
      await this.logSyncAudit({
        userId,
        action: 'sync.block.deleted',
        resourceType: 'note_block',
        resourceId: b.id,
        oldState: existing || {},
        newState: { ...b.changes },
        fields: ['type', 'position', 'content'],
        metadata: {
          mutationId: b.mutationId,
          noteId: existing?.noteId,
          version: nextVersion,
          deviceId,
        },
      });

      return { applied: true, blockId: b.id };
    }

    const targetNoteId = b.changes?.noteId ?? existing?.noteId;
    if (!targetNoteId) {
      this.logger.warn(
        `Block upsert skipped: missing noteId for block ${b.id}`,
      );
      return { applied: false, blockId: b.id };
    }

    // Only verify parent note when creating a new block or moving to a different note
    const needsParentCheck = !existing || targetNoteId !== existing.noteId;
    if (needsParentCheck) {
      const parentNote = await prismaClient.note.findFirst({
        where: { id: targetNoteId, userId },
        select: { id: true },
      });

      if (!parentNote) {
        throw new UnprocessableEntityException(
          `Cannot upsert block ${b.id}: parent note ${targetNoteId} not found for user ${userId}`,
        );
      }
    }

    const resolvedType = b.changes.type ?? existing?.type ?? 'text';
    const nextContent = packServerBlockContent(
      resolvedType,
      b.changes,
      existing?.content,
    );

    const blockPatch: Prisma.NoteBlockUpdateInput = {
      type: resolvedType,
      position: b.changes.position ?? existing?.position,
      content: nextContent as unknown as Prisma.InputJsonValue,
      version: nextVersion,
    };
    if (b.changes.deletedAt !== undefined) {
      blockPatch.deletedAt = b.changes.deletedAt
        ? new Date(b.changes.deletedAt)
        : null;
    }

    if (existing) {
      await prismaClient.noteBlock.update({
        where: { id: b.id },
        data: blockPatch,
        select: { id: true },
      });
    } else {
      await prismaClient.noteBlock.create({
        data: {
          id: b.id,
          noteId: targetNoteId,
          type: resolvedType,
          position: b.changes.position ?? 0,
          content: nextContent as unknown as Prisma.InputJsonValue,
          version: nextVersion,
          createdAt: b.changes.createdAt
            ? new Date(b.changes.createdAt)
            : clientUpdatedAt,
          deletedAt: b.changes.deletedAt ? new Date(b.changes.deletedAt) : null,
        },
        select: { id: true },
      });
    }

    // Log sync mutation to unified audit log
    await this.logSyncAudit({
      userId,
      action:
        b.action === 'delete' ? 'sync.block.deleted' : 'sync.block.updated',
      resourceType: 'note_block',
      resourceId: b.id,
      oldState: existing || {},
      newState: {
        ...b.changes,
        content: nextContent,
      },
      fields: ['type', 'position', 'content'],
      metadata: {
        mutationId: b.mutationId,
        noteId: existing?.noteId ?? b.changes.noteId,
        version: nextVersion,
        deviceId,
      },
    });

    this.logger.debug(
      `[LWW:NoteBlock:Applied] id=${b.id} action=${b.action} version=${nextVersion} isExisting=${!!existing}`,
    );

    return { applied: true, blockId: b.id };
  }

  async upsertReminderWithLww(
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

    const isDelete = r.action === 'delete';

    if (isDelete) {
      if (!existing) {
        return { applied: false, reminderId: r.id };
      }
      await prismaClient.reminder.update({
        where: { id: r.id },
        data: { deletedAt: new Date() },
        select: { id: true },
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
          ...(validatedNoteId !== undefined && { noteId: validatedNoteId }),
          ...(r.changes?.title !== undefined && { title: r.changes.title }),
          ...(r.changes?.dueAt !== undefined && {
            dueAt: new Date(r.changes.dueAt),
          }),
          ...(r.changes?.repeat !== undefined && {
            repeat: r.changes.repeat as any,
          }),
          ...(r.changes?.repeatInterval !== undefined && {
            repeatInterval: r.changes.repeatInterval,
          }),
          ...(r.changes?.maxRepeats !== undefined && {
            maxRepeats: r.changes.maxRepeats,
          }),
          ...(r.changes?.repeatCount !== undefined && {
            repeatCount: r.changes.repeatCount,
          }),
          ...(r.changes?.isCompleted !== undefined && {
            isCompleted: r.changes.isCompleted,
          }),
          ...(r.changes?.notificationId !== undefined && {
            notificationId: r.changes.notificationId,
          }),
          ...(r.changes?.deletedAt !== undefined && {
            deletedAt: r.changes.deletedAt
              ? new Date(r.changes.deletedAt)
              : null,
          }),
        },
        select: { id: true },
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
          deletedAt: r.changes?.deletedAt
            ? new Date(r.changes.deletedAt)
            : null,
        },
        select: { id: true },
      });
    }

    // Log sync mutation to unified audit log
    await this.logSyncAudit({
      userId,
      action:
        r.action === 'delete'
          ? 'sync.reminder.deleted'
          : 'sync.reminder.updated',
      resourceType: 'reminder',
      resourceId: r.id,
      oldState: existing || {},
      newState: { ...r.changes },
      fields: [
        'title',
        'dueAt',
        'repeat',
        'repeatInterval',
        'maxRepeats',
        'isCompleted',
      ],
      metadata: {
        mutationId: r.mutationId,
        noteId: validatedNoteId,
        version: nextVersion,
        deviceId,
      },
    });

    return { applied: true, reminderId: r.id };
  }

  /**
   * Helper to compute diffs and log sync mutations to the unified AuditLog service.
   */
  private async logSyncAudit(params: {
    userId: string;
    action: string;
    resourceType: 'note' | 'note_block' | 'reminder';
    resourceId: string;
    oldState: Record<string, unknown>;
    newState: Record<string, unknown>;
    fields: string[];
    metadata: {
      mutationId?: string;
      version?: number;
      deviceId?: string;
      noteId?: string | null;
      [key: string]: unknown;
    };
  }): Promise<void> {
    const changes = this.auditService.trackChanges(
      params.oldState,
      params.newState,
      params.fields,
    );

    const oldVersion = params.oldState.version;
    const newVersion = params.metadata.version;
    const details = [
      `${params.action?.split('.').pop()} mutation applied to ${params.resourceType}.`,
      oldVersion !== undefined && newVersion !== undefined
        ? ` Version ${String(oldVersion)} -> ${String(newVersion)}`
        : '',
    ].join('');

    await this.auditService.log({
      userId: params.userId,
      action: params.action,
      severity: 'INFO',
      resourceType: params.resourceType,
      resourceId: params.resourceId,
      details,
      changes: Object.keys(changes).length > 0 ? changes : undefined,
      metadata: {
        source: 'sync',
        ...params.metadata,
      },
      isSystem: true,
    });
  }
}
