import {
  Injectable,
  Logger,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import type { NoteBlock, NoteMutationPayload } from '@repo/types';
import type { Prisma } from '../../generated/prisma/client.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { stripUndefined } from '../../common/utils/object.util.js';
import { CreateNoteDto } from './dto/create-note.dto.js';
import { UpdateNoteDto } from './dto/update-note.dto.js';
import { ListNotesQueryDto } from './dto/list-notes-query.dto.js';
import { UpsertBlockDto } from './dto/upsert-block.dto.js';
import { BlockMutationDto } from '../sync/dto/sync-push.dto.js';
import { evaluateLww, type LwwUpsertResult } from '../sync/lww.util.js';
import {
  packServerBlockContent,
  unpackServerNoteBlock,
} from './block-content.codec.js';
import { AuditService } from '../audit/audit.service.js';
import type { MutationContext } from '../audit/audit.types.js';

export type NoteSyncData = NoteMutationPayload;

const NOTE_AUDIT_FIELDS = [
  'title',
  'content',
  'isPinned',
  'isArchived',
  'folderId',
  'tags',
  'summary',
  'deletedAt',
] as const;

const BLOCK_AUDIT_FIELDS = ['type', 'position', 'content'] as const;

const DISCOVERY_NOTE_SELECT = {
  id: true,
  title: true,
  content: true,
  tags: true,
  folderId: true,
  isPinned: true,
  isArchived: true,
  updatedAt: true,
  folder: { select: { name: true } },
} as const;

@Injectable()
export class NotesService {
  private readonly logger = new Logger(NotesService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
  ) {}

  private async executeTx<T>(
    fn: (tx: Prisma.TransactionClient) => Promise<T>,
  ): Promise<T> {
    if (typeof this.prisma.$transaction === 'function') {
      return this.prisma.$transaction(fn);
    }
    return fn(this.prisma as unknown as Prisma.TransactionClient);
  }

  /**
   * Discovery search across title, content, tags, and active block content (used by Agent & MCP).
   */
  async searchNotes(
    userId: string,
    params: {
      query: string;
      folderId?: string | null;
      limit?: number | null;
      includeArchived?: boolean | null;
    },
  ) {
    return this.prisma.note.findMany({
      where: {
        userId,
        deletedAt: null,
        ...(params.includeArchived ? {} : { isArchived: false }),
        ...(params.folderId ? { folderId: params.folderId } : {}),
        OR: [
          { title: { contains: params.query, mode: 'insensitive' } },
          { content: { contains: params.query, mode: 'insensitive' } },
          { tags: { has: params.query } },
          {
            blocks: {
              some: {
                deletedAt: null,
                content: { string_contains: params.query },
              },
            },
          },
        ],
      },
      select: DISCOVERY_NOTE_SELECT,
      orderBy: [{ isPinned: 'desc' }, { updatedAt: 'desc' }],
      take: params.limit ?? 10,
    });
  }

  /**
   * Lists recent active notes with folder name for Agent & MCP discovery.
   */
  async listRecentNotes(
    userId: string,
    params: {
      limit?: number | null;
      pinnedOnly?: boolean | null;
      includeArchived?: boolean | null;
    } = {},
  ) {
    return this.prisma.note.findMany({
      where: {
        userId,
        deletedAt: null,
        ...(params.includeArchived ? {} : { isArchived: false }),
        ...(params.pinnedOnly ? { isPinned: true } : {}),
      },
      select: DISCOVERY_NOTE_SELECT,
      orderBy: [{ isPinned: 'desc' }, { updatedAt: 'desc' }],
      take: params.limit ?? 8,
    });
  }

  /**
   * Finds a single active note with folder metadata and unpacked ordered blocks (used by Agent & MCP).
   */
  async findNoteWithDetails(userId: string, id: string) {
    const note = await this.prisma.note.findFirst({
      where: { id, userId, deletedAt: null },
      include: {
        folder: { select: { id: true, name: true, color: true, isLocked: true } },
        blocks: { where: { deletedAt: null }, orderBy: { position: 'asc' } },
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
   * Finds a single active block belonging to an active owned note.
   */
  async findActiveBlock(userId: string, noteId: string, blockId: string) {
    const parentNote = await this.prisma.note.findFirst({
      where: { id: noteId, userId, deletedAt: null },
    });
    if (!parentNote) {
      throw new NotFoundException(`Note with id "${noteId}" not found.`);
    }

    const block = await this.prisma.noteBlock.findFirst({
      where: { id: blockId, noteId, deletedAt: null },
    });
    if (!block) {
      throw new NotFoundException(
        `Block "${blockId}" not found in note "${noteId}".`,
      );
    }

    return { note: parentNote, block };
  }

  /**
   * Loads active, non-archived notes by folderId or explicit noteIds for knowledge synthesis.
   */
  async findNotesForSynthesis(
    userId: string,
    params: {
      folderId?: string | null;
      noteIds?: string[] | null;
      limit?: number;
    },
  ) {
    const where: Prisma.NoteWhereInput = {
      userId,
      deletedAt: null,
      isArchived: false,
      ...(params.noteIds && params.noteIds.length > 0
        ? { id: { in: params.noteIds } }
        : params.folderId
          ? { folderId: params.folderId }
          : {}),
    };

    return this.prisma.note.findMany({
      where,
      select: {
        id: true,
        title: true,
        content: true,
        tags: true,
        updatedAt: true,
      },
      take: params.limit ?? 15,
      orderBy: { updatedAt: 'desc' },
    });
  }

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
      folderId: filters.folderId,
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
      skip: filters.offset,
      take: filters.limit,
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
   * Validates folder ownership if a non-null folderId is provided; returns null if missing.
   */
  private async resolveFolderId(
    userId: string,
    folderId: string | null | undefined,
    prismaClient: Prisma.TransactionClient | PrismaService = this.prisma,
  ): Promise<string | null | undefined> {
    if (folderId === undefined) return undefined;
    if (folderId === null) return null;

    const folderExists = await prismaClient.folder.findFirst({
      where: { id: folderId, userId },
      select: { id: true },
    });
    return folderExists ? folderId : null;
  }

  /**
   * Creates a new note (canonical entrypoint for Web REST, Sync, Agent, and MCP).
   * Optionally creates initial blocks atomically inside a transaction.
   */
  async create(
    userId: string,
    dto: CreateNoteDto & {
      version?: number;
      createdAt?: Date;
      deletedAt?: Date | null;
      blocks?: Array<{ type: 'text' | 'list' | 'media'; content: unknown }>;
    },
    options?: {
      ctx?: MutationContext;
      prismaClient?: Prisma.TransactionClient | PrismaService;
    },
  ) {
    const prismaClient = options?.prismaClient ?? this.prisma;
    const ctx: MutationContext = options?.ctx ?? { source: 'web' };
    const validatedFolderId = await this.resolveFolderId(
      userId,
      dto.folderId,
      prismaClient,
    );

    const nextVersion = dto.version ?? 1;
    const tagsArray = Array.isArray(dto.tags) ? dto.tags : [];
    const initialBlocks = dto.blocks ?? [];

    const createData: Prisma.NoteUncheckedCreateInput = {
      id: dto.id,
      userId,
      folderId: validatedFolderId ?? null,
      title: dto.title ?? '',
      content: dto.content ?? '',
      tags: tagsArray,
      isPinned: dto.isPinned ?? false,
      isArchived: dto.isArchived ?? false,
      summary: dto.summary ?? null,
      ...(dto.settings !== undefined
        ? {
            settings:
              dto.settings === null
                ? (null as unknown as Prisma.InputJsonValue)
                : (dto.settings as Prisma.InputJsonValue),
          }
        : {}),
      version: nextVersion,
      createdAt: dto.createdAt,
      deletedAt: dto.deletedAt,
    };

    const created =
      initialBlocks.length > 0 && !options?.prismaClient
        ? await this.executeTx(async (tx) => {
            const note = await tx.note.create({ data: createData });
            await tx.noteBlock.createMany({
              data: initialBlocks.map((b, idx) => ({
                id: randomUUID(),
                noteId: note.id,
                type: b.type,
                position: idx,
                content: b.content as Prisma.InputJsonValue,
                version: 1,
              })),
            });
            return note;
          })
        : await prismaClient.note.create({ data: createData });

    await this.auditService.logEntityEvent({
      userId,
      ctx,
      action: `${ctx.source}.note.created`,
      resourceType: 'note',
      resourceId: created.id,
      metadata: stripUndefined({
        version: nextVersion,
        folderId: createData.folderId,
        blocksCount: initialBlocks.length > 0 ? initialBlocks.length : undefined,
      }),
    });

    return created;
  }

  /**
   * Updates an existing note with versioning and unified audit logging.
   */
  async update(
    userId: string,
    id: string,
    dto: UpdateNoteDto & {
      version?: number;
      createdAt?: Date;
      deletedAt?: Date | null;
    },
    options?: {
      ctx?: MutationContext;
      existing?: Record<string, unknown>;
      prismaClient?: Prisma.TransactionClient | PrismaService;
    },
  ) {
    const prismaClient = options?.prismaClient ?? this.prisma;
    const ctx: MutationContext = options?.ctx ?? { source: 'web' };
    const existing =
      options?.existing ??
      ((await this.findOne(userId, id)) as unknown as Record<string, unknown>);

    const validatedFolderId = await this.resolveFolderId(
      userId,
      dto.folderId,
      prismaClient,
    );

    const updated = await prismaClient.note.update({
      where: { id },
      data: {
        folderId: validatedFolderId,
        title: dto.title,
        content: dto.content,
        tags:
          dto.tags !== undefined
            ? Array.isArray(dto.tags)
              ? dto.tags
              : []
            : undefined,
        isPinned: dto.isPinned,
        isArchived: dto.isArchived,
        summary: dto.summary,
        ...(dto.settings !== undefined
          ? {
              settings:
                dto.settings === null
                  ? (null as unknown as Prisma.InputJsonValue)
                  : (dto.settings as Prisma.InputJsonValue),
            }
          : {}),
        deletedAt: dto.deletedAt,
        createdAt: dto.createdAt,
        version: dto.version ?? { increment: 1 },
      },
    });

    const nextVersion =
      dto.version ??
      (typeof updated?.version === 'number'
        ? updated.version
        : typeof existing.version === 'number'
          ? existing.version + 1
          : undefined);

    const verb = dto.deletedAt ? 'deleted' : 'updated';

    await this.auditService.logEntityMutation({
      userId,
      ctx,
      action: `${ctx.source}.note.${verb}`,
      resourceType: 'note',
      resourceId: id,
      oldState: existing,
      newState: stripUndefined({
        ...dto,
        folderId: validatedFolderId,
      }),
      fields: NOTE_AUDIT_FIELDS,
      metadata: stripUndefined({ version: nextVersion }),
    });

    return updated;
  }

  /**
   * Soft deletes a note by stamping deletedAt.
   */
  async softDelete(userId: string, id: string, ctx?: MutationContext) {
    return this.update(
      userId,
      id,
      { deletedAt: new Date() },
      { ctx: { source: 'web', severity: 'WARN', ...ctx } },
    );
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
  async restore(userId: string, id: string, ctx?: MutationContext) {
    const existing = await this.prisma.note.findFirst({
      where: { id, userId, deletedAt: { not: null } },
    });
    if (!existing) {
      throw new NotFoundException(`Trashed note with id "${id}" not found.`);
    }

    const effectiveCtx: MutationContext = ctx ?? { source: 'web' };
    const restored = await this.prisma.note.update({
      where: { id },
      data: {
        deletedAt: null,
        version: { increment: 1 },
      },
    });

    await this.auditService.logEntityMutation({
      userId,
      ctx: effectiveCtx,
      action: `${effectiveCtx.source}.note.restored`,
      resourceType: 'note',
      resourceId: id,
      oldState: existing as unknown as Record<string, unknown>,
      newState: { deletedAt: null },
      fields: ['deletedAt'],
      metadata: { version: restored?.version ?? existing.version + 1 },
    });

    return restored;
  }

  /**
   * Permanently deletes an owned note (cascades note_blocks & reminders).
   */
  async permanentDelete(userId: string, id: string, ctx?: MutationContext) {
    const existing = await this.prisma.note.findFirst({
      where: { id, userId },
    });
    if (!existing) {
      throw new NotFoundException(`Note with id "${id}" not found.`);
    }

    await this.prisma.note.delete({ where: { id } });

    const effectiveCtx: MutationContext = ctx ?? { source: 'web' };
    await this.auditService.logEntityEvent({
      userId,
      ctx: effectiveCtx,
      action: `${effectiveCtx.source}.note.deleted`,
      resourceType: 'note',
      resourceId: id,
      severity: effectiveCtx.severity ?? 'WARN',
      metadata: {
        hardDelete: true,
        title: existing.title,
        version: existing.version,
        deletedAt: new Date().toISOString(),
      },
    });

    return { id, title: existing.title, deleted: true };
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
    ctx?: MutationContext,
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

    const effectiveCtx: MutationContext = ctx ?? { source: 'web' };
    if (existing) {
      await this.auditService.logEntityMutation({
        userId,
        ctx: effectiveCtx,
        action: `${effectiveCtx.source}.note_block.updated`,
        resourceType: 'note_block',
        resourceId: blockId,
        oldState: existing as unknown as Record<string, unknown>,
        newState: {
          type: dto.type,
          position: resolvedPosition,
          content: packedContent,
        },
        fields: BLOCK_AUDIT_FIELDS,
        metadata: {
          noteId,
          version: saved?.version ?? existing.version + 1,
        },
      });
    } else {
      await this.auditService.logEntityEvent({
        userId,
        ctx: effectiveCtx,
        action: `${effectiveCtx.source}.note_block.created`,
        resourceType: 'note_block',
        resourceId: blockId,
        metadata: {
          noteId,
          type: dto.type,
          position: resolvedPosition,
          version: saved?.version ?? 1,
        },
      });
    }

    return unpackServerNoteBlock(saved);
  }

  /**
   * Inserts a new block at an optional position (shifting subsequent blocks) and logs audit.
   */
  async addBlock(
    userId: string,
    noteId: string,
    input: {
      type: 'text' | 'list' | 'media';
      content: unknown;
      position?: number | null;
    },
    ctx?: MutationContext,
  ): Promise<{ blockId: string; type: 'text' | 'list' | 'media'; position: number }> {
    const existingNote = await this.prisma.note.findFirst({
      where: { id: noteId, userId, deletedAt: null },
      include: {
        blocks: {
          where: { deletedAt: null },
          orderBy: { position: 'asc' },
        },
      },
    });
    if (!existingNote) {
      throw new NotFoundException(`Note with id "${noteId}" not found.`);
    }

    const currentBlocks = existingNote.blocks;
    const targetPosition =
      input.position != null
        ? Math.max(0, Math.min(input.position, currentBlocks.length))
        : currentBlocks.length;

    const newBlockId = randomUUID();
    const now = new Date();

    await this.executeTx(async (tx) => {
      if (targetPosition < currentBlocks.length) {
        await tx.noteBlock.updateMany({
          where: {
            noteId,
            deletedAt: null,
            position: { gte: targetPosition },
          },
          data: {
            position: { increment: 1 },
            updatedAt: now,
            version: { increment: 1 },
          },
        });
      }

      await tx.noteBlock.create({
        data: {
          id: newBlockId,
          noteId,
          type: input.type,
          position: targetPosition,
          content: input.content as Prisma.InputJsonValue,
          version: 1,
        },
      });

      await tx.note.update({
        where: { id: noteId },
        data: {
          version: { increment: 1 },
          updatedAt: now,
        },
      });
    });

    const effectiveCtx: MutationContext = ctx ?? { source: 'web' };
    await this.auditService.logEntityEvent({
      userId,
      ctx: effectiveCtx,
      action: `${effectiveCtx.source}.note_block.created`,
      resourceType: 'note_block',
      resourceId: newBlockId,
      metadata: {
        noteId,
        blockId: newBlockId,
        type: input.type,
        position: targetPosition,
        version: 1,
      },
    });

    return { blockId: newBlockId, type: input.type, position: targetPosition };
  }

  /**
   * Updates an existing active block's type/content, bumps parent note, and logs audit.
   */
  async updateBlockContent(
    userId: string,
    noteId: string,
    blockId: string,
    input: {
      type: 'text' | 'list' | 'media';
      content: unknown;
    },
    ctx?: MutationContext,
    existingBlock?: { id: string; type: string; position: number; content: unknown; version: number },
  ): Promise<{ noteId: string; blockId: string }> {
    const block =
      existingBlock ?? (await this.findActiveBlock(userId, noteId, blockId)).block;

    const now = new Date();
    await this.executeTx(async (tx) => {
      await tx.noteBlock.update({
        where: { id: blockId },
        data: {
          type: input.type,
          content: input.content as Prisma.InputJsonValue,
          version: { increment: 1 },
          updatedAt: now,
        },
      });

      await tx.note.update({
        where: { id: noteId },
        data: {
          version: { increment: 1 },
          updatedAt: now,
        },
      });
    });

    const effectiveCtx: MutationContext = ctx ?? { source: 'web' };
    await this.auditService.logEntityMutation({
      userId,
      ctx: effectiveCtx,
      action: `${effectiveCtx.source}.note_block.updated`,
      resourceType: 'note_block',
      resourceId: blockId,
      oldState: {
        type: block.type,
        position: block.position,
        content: block.content,
        version: block.version,
      },
      newState: {
        type: input.type,
        content: input.content,
      },
      fields: BLOCK_AUDIT_FIELDS,
      metadata: {
        noteId,
        blockId,
        version: block.version + 1,
      },
    });

    return { noteId, blockId };
  }

  /**
   * Attaches deduplicated images to an existing or newly created media block on an owned note.
   */
  async attachImagesToNote(
    userId: string,
    noteId: string,
    input: {
      images: Array<{ url: string; name?: string | null; caption?: string | null }>;
      createNewBlock?: boolean | null;
    },
    ctx?: MutationContext,
  ) {
    const existingNote = await this.prisma.note.findFirst({
      where: { id: noteId, userId, deletedAt: null },
    });
    if (!existingNote) {
      throw new NotFoundException(`Note with id "${noteId}" not found.`);
    }

    const shouldCreateNewBlock = input.createNewBlock ?? false;
    const uniqueByUrl = new Map<
      string,
      { url: string; name?: string; caption?: string }
    >();
    for (const img of input.images) {
      const url = img.url.trim();
      if (!url) continue;
      uniqueByUrl.set(url, {
        url,
        name: img.name?.trim() || undefined,
        caption: img.caption?.trim() || undefined,
      });
    }
    const dedupedBatch = Array.from(uniqueByUrl.values());

    let resolvedBlockId = '';
    let isNewBlock = false;
    let previousContent: unknown = null;
    let nextContent: unknown = null;
    let nextVersion = 1;
    let newMediaItems: Array<{
      id: string;
      mediaType: 'image';
      url: string;
      localUri: string;
      name?: string;
      caption?: string;
    }> = [];
    let totalInBlock = 0;

    await this.executeTx(async (tx) => {
      const existingMediaBlock = !shouldCreateNewBlock
        ? await tx.noteBlock.findFirst({
            where: { noteId, type: 'media', deletedAt: null },
            orderBy: { position: 'asc' },
          })
        : null;

      if (existingMediaBlock) {
        const currentItems = Array.isArray(existingMediaBlock.content)
          ? (existingMediaBlock.content as Array<Record<string, unknown>>)
          : [];
        const existingUrls = new Set(
          currentItems
            .map((item) =>
              typeof item?.url === 'string' ? item.url.trim() : '',
            )
            .filter(Boolean),
        );

        newMediaItems = dedupedBatch
          .filter((img) => !existingUrls.has(img.url))
          .map((img) => ({
            id: randomUUID(),
            mediaType: 'image' as const,
            url: img.url,
            localUri: '',
            name: img.name,
            caption: img.caption,
          }));

        totalInBlock = currentItems.length + newMediaItems.length;
        resolvedBlockId = existingMediaBlock.id;
        previousContent = currentItems;
        nextContent = [...currentItems, ...newMediaItems];
        nextVersion = existingMediaBlock.version + 1;

        if (newMediaItems.length > 0) {
          await tx.noteBlock.update({
            where: { id: existingMediaBlock.id },
            data: {
              content: nextContent as Prisma.InputJsonValue,
              version: { increment: 1 },
              updatedAt: new Date(),
            },
          });
        }
      } else {
        isNewBlock = true;
        resolvedBlockId = randomUUID();
        newMediaItems = dedupedBatch.map((img) => ({
          id: randomUUID(),
          mediaType: 'image' as const,
          url: img.url,
          localUri: '',
          name: img.name,
          caption: img.caption,
        }));
        totalInBlock = newMediaItems.length;
        nextContent = newMediaItems;
        nextVersion = 1;

        const blockCount = await tx.noteBlock.count({
          where: { noteId, deletedAt: null },
        });

        await tx.noteBlock.create({
          data: {
            id: resolvedBlockId,
            noteId,
            type: 'media',
            position: blockCount,
            content: newMediaItems as Prisma.InputJsonValue,
            version: 1,
          },
        });
      }

      if (newMediaItems.length > 0 || isNewBlock) {
        await tx.note.update({
          where: { id: noteId },
          data: {
            version: { increment: 1 },
            updatedAt: new Date(),
          },
        });
      }
    });

    const skippedDuplicates = input.images.length - newMediaItems.length;
    const stats = {
      requested: input.images.length,
      attached: newMediaItems.length,
      skippedDuplicates,
      totalInBlock,
    };

    const effectiveCtx: MutationContext = ctx ?? { source: 'web' };
    const imageAuditMetadata = {
      noteId,
      blockId: resolvedBlockId,
      imagesCount: newMediaItems.length,
      imageIds: newMediaItems.map((i) => i.id),
      firstUrl: newMediaItems[0]?.url,
      stats,
      version: nextVersion,
    };

    if (isNewBlock) {
      await this.auditService.logEntityEvent({
        userId,
        ctx: effectiveCtx,
        action: `${effectiveCtx.source}.note_block.created`,
        resourceType: 'note_block',
        resourceId: resolvedBlockId,
        metadata: imageAuditMetadata,
      });
    } else {
      await this.auditService.logEntityMutation({
        userId,
        ctx: effectiveCtx,
        action: `${effectiveCtx.source}.note_block.updated`,
        resourceType: 'note_block',
        resourceId: resolvedBlockId,
        oldState: { type: 'media', content: previousContent },
        newState: { type: 'media', content: nextContent },
        fields: ['type', 'content'],
        metadata: imageAuditMetadata,
      });
    }

    return {
      noteId,
      blockId: resolvedBlockId,
      imagesCount: newMediaItems.length,
      imageIds: newMediaItems.map((i) => i.id),
      isNewBlock,
      stats,
    };
  }

  /**
   * Soft-deletes a single NoteBlock using a tombstone so delta-pull propagates to mobile/desktop.
   * Optionally re-indexes remaining active blocks (used by Agent/MCP).
   */
  async softDeleteBlock(
    userId: string,
    noteId: string,
    blockId: string,
    options?: { reindex?: boolean; ctx?: MutationContext },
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
    const runDelete = async (tx: Prisma.TransactionClient | PrismaService) => {
      await tx.noteBlock.update({
        where: { id: blockId },
        data: {
          deletedAt: now,
          version: { increment: 1 },
          updatedAt: now,
        },
      });

      if (options?.reindex) {
        const remainingBlocks = await tx.noteBlock.findMany({
          where: { noteId, deletedAt: null },
          orderBy: { position: 'asc' },
        });

        for (let i = 0; i < remainingBlocks.length; i++) {
          if (remainingBlocks[i].position !== i) {
            await tx.noteBlock.update({
              where: { id: remainingBlocks[i].id },
              data: {
                position: i,
                version: { increment: 1 },
                updatedAt: now,
              },
            });
          }
        }
      }

      await tx.note.update({
        where: { id: noteId },
        data: {
          ...(options?.reindex && { version: { increment: 1 } }),
          updatedAt: now,
        },
      });
    };

    if (options?.reindex) {
      await this.executeTx(runDelete);
    } else {
      await runDelete(this.prisma);
    }

    const effectiveCtx: MutationContext = options?.ctx ?? { source: 'web' };
    await this.auditService.logEntityMutation({
      userId,
      ctx: effectiveCtx,
      action: `${effectiveCtx.source}.note_block.deleted`,
      resourceType: 'note_block',
      resourceId: blockId,
      severity: effectiveCtx.severity ?? 'WARN',
      oldState: existing as unknown as Record<string, unknown>,
      newState: { deletedAt: now.toISOString() },
      fields: ['deletedAt'],
      metadata: {
        noteId,
        blockId,
        version: existing.version + 1,
      },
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
    const syncCtx: MutationContext = {
      source: 'sync',
      isSystem: true,
      deviceId,
      mutationId: n.mutationId,
    };

    const parsedDeletedAt =
      n.changes.deletedAt !== undefined
        ? n.changes.deletedAt
          ? new Date(n.changes.deletedAt)
          : null
        : undefined;
    const parsedCreatedAt = n.changes.createdAt
      ? new Date(n.changes.createdAt)
      : undefined;

    if (existing) {
      await this.update(
        userId,
        n.id,
        stripUndefined({
          folderId: n.changes.folderId,
          title: n.changes.title,
          content: n.changes.content,
          tags: n.changes.tags,
          isPinned: n.changes.isPinned,
          isArchived: n.changes.isArchived,
          summary: n.changes.summary,
          settings: n.changes.settings as Record<string, unknown> | null | undefined,
          deletedAt: parsedDeletedAt,
          createdAt: parsedCreatedAt,
          version: nextVersion,
        }),
        {
          ctx: syncCtx,
          existing: existing as unknown as Record<string, unknown>,
          prismaClient,
        },
      );
    } else {
      await this.create(
        userId,
        {
          id: n.id,
          folderId: n.changes.folderId ?? null,
          title: n.changes.title ?? '',
          content: n.changes.content ?? '',
          tags: Array.isArray(n.changes?.tags) ? n.changes.tags : [],
          isPinned: n.changes.isPinned ?? false,
          isArchived: n.changes.isArchived ?? false,
          summary: n.changes.summary ?? null,
          settings: (n.changes.settings as Record<string, unknown> | null | undefined) ?? null,
          version: nextVersion,
          createdAt: parsedCreatedAt ?? clientUpdatedAt,
          deletedAt: parsedDeletedAt ?? null,
        },
        {
          ctx: syncCtx,
          prismaClient,
        },
      );
    }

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
      const deletedAt = new Date();
      await prismaClient.noteBlock.update({
        where: { id: b.id },
        data: {
          deletedAt,
          version: nextVersion,
        },
        select: { id: true },
      });

      this.logger.debug(
        `[LWW:NoteBlock:Tombstone] id=${b.id} noteId=${existing.noteId}`,
      );

      // Log sync mutation to unified audit log
      await this.auditService.logEntityMutation({
        userId,
        ctx: {
          source: 'sync',
          isSystem: true,
          deviceId,
          mutationId: b.mutationId,
        },
        action: 'sync.note_block.deleted',
        resourceType: 'note_block',
        resourceId: b.id,
        severity: 'WARN',
        oldState: { deletedAt: existing.deletedAt, version: existing.version },
        newState: { deletedAt },
        fields: ['deletedAt'],
        metadata: {
          noteId: existing.noteId,
          version: nextVersion,
        },
      });

      return { applied: true, blockId: b.id };
    }

    const targetNoteId = b.changes?.noteId ?? existing?.noteId;
    if (!targetNoteId) {
      this.logger.warn(`Block upsert skipped: missing noteId for block ${b.id}`);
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
      blockPatch.deletedAt = b.changes.deletedAt ? new Date(b.changes.deletedAt) : null;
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
          createdAt: b.changes.createdAt ? new Date(b.changes.createdAt) : clientUpdatedAt,
          deletedAt: b.changes.deletedAt ? new Date(b.changes.deletedAt) : null,
        },
        select: { id: true },
      });
    }

    // Log sync mutation to unified audit log
    const blockSyncCtx: MutationContext = {
      source: 'sync',
      isSystem: true,
      deviceId,
      mutationId: b.mutationId,
    };

    if (existing) {
      await this.auditService.logEntityMutation({
        userId,
        ctx: blockSyncCtx,
        action:
          b.action === 'delete'
            ? 'sync.note_block.deleted'
            : 'sync.note_block.updated',
        resourceType: 'note_block',
        resourceId: b.id,
        oldState: existing as unknown as Record<string, unknown>,
        newState: {
          ...b.changes,
          content: nextContent,
        },
        fields: BLOCK_AUDIT_FIELDS,
        metadata: {
          noteId: existing.noteId,
          version: nextVersion,
        },
      });
    } else {
      await this.auditService.logEntityEvent({
        userId,
        ctx: blockSyncCtx,
        action: 'sync.note_block.created',
        resourceType: 'note_block',
        resourceId: b.id,
        metadata: {
          noteId: targetNoteId,
          type: resolvedType,
          version: nextVersion,
        },
      });
    }

    this.logger.debug(
      `[LWW:NoteBlock:Applied] id=${b.id} action=${b.action} version=${nextVersion} isExisting=${!!existing}`,
    );

    return { applied: true, blockId: b.id };
  }
}