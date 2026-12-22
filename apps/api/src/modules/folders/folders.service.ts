import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import type { FolderMutationPayload } from '@repo/types';
import { DEFAULT_FOLDER_COLOR } from '@repo/utils/constants';
import type { Prisma } from '../../generated/prisma/client.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { stripUndefined } from '../../common/utils/object.util.js';
import { AuditService } from '../audit/audit.service.js';
import type { MutationContext } from '../audit/audit.types.js';
import { evaluateLww, type LwwUpsertResult } from '../sync/lww.util.js';
import { CreateFolderDto } from './dto/create-folder.dto.js';
import { UpdateFolderDto } from './dto/update-folder.dto.js';

export type FolderSyncData = FolderMutationPayload;

const FOLDER_AUDIT_FIELDS = [
  'name',
  'color',
  'icon',
  'isLocked',
  'pinCode',
  'sortOrder',
  'deletedAt',
];

@Injectable()
export class FoldersService {
  private readonly logger = new Logger(FoldersService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
  ) {}

  /**
   * Retrieves all active (non-deleted) folders for a user.
   */
  async findAll(userId: string) {
    return this.prisma.folder.findMany({
      where: {
        userId,
        deletedAt: null,
      },
      orderBy: {
        sortOrder: 'asc',
      },
    });
  }

  /**
   * Discovery search for folders with active note counts (used by Agent & MCP).
   */
  async searchFolders(
    userId: string,
    params: { query?: string | null; limit?: number | null } = {},
  ) {
    const trimmedQuery = params.query?.trim();
    return this.prisma.folder.findMany({
      where: {
        userId,
        deletedAt: null,
        ...(trimmedQuery
          ? { name: { contains: trimmedQuery, mode: 'insensitive' } }
          : {}),
      },
      select: {
        id: true,
        name: true,
        color: true,
        icon: true,
        isLocked: true,
        _count: { select: { notes: { where: { deletedAt: null } } } },
      },
      orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
      take: params.limit ?? 30,
    });
  }

  /**
   * Finds an active folder by case-insensitive name for a user.
   */
  async findByName(userId: string, name: string) {
    return this.prisma.folder.findFirst({
      where: {
        userId,
        name: { equals: name.trim(), mode: 'insensitive' },
        deletedAt: null,
      },
    });
  }

  /**
   * Retrieves a single folder by ID.
   */
  async findOne(userId: string, id: string) {
    const folder = await this.prisma.folder.findFirst({
      where: { id, userId, deletedAt: null },
    });

    if (!folder) {
      throw new NotFoundException(`Folder with ID ${id} not found`);
    }

    return folder;
  }

  /**
   * Creates a new folder (canonical entrypoint for Web REST, Sync, Agent, and MCP).
   */
  async create(
    userId: string,
    dto: CreateFolderDto & {
      id?: string;
      version?: number;
      createdAt?: Date;
      deletedAt?: Date | null;
    },
    options?: {
      ctx?: MutationContext;
      prismaClient?: Prisma.TransactionClient | PrismaService;
    },
  ) {
    const prismaClient = options?.prismaClient ?? this.prisma;
    const ctx: MutationContext = options?.ctx ?? { source: 'web' };
    const nextVersion = dto.version ?? 1;

    const created = await prismaClient.folder.create({
      data: {
        id: dto.id,
        userId,
        name: dto.name,
        color: dto.color ?? DEFAULT_FOLDER_COLOR,
        icon: dto.icon ?? 'folder',
        isLocked: dto.isLocked ?? false,
        pinCode: dto.pinCode ?? null,
        sortOrder: dto.sortOrder ?? 0,
        version: nextVersion,
        createdAt: dto.createdAt,
        deletedAt: dto.deletedAt,
      },
    });

    await this.auditService.logEntityEvent({
      userId,
      ctx,
      action: `${ctx.source}.folder.created`,
      resourceType: 'folder',
      resourceId: created.id,
      metadata: { version: nextVersion, name: dto.name },
    });

    return created;
  }

  /**
   * Updates an existing folder with versioning and unified audit logging.
   */
  async update(
    userId: string,
    id: string,
    dto: UpdateFolderDto & {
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

    const updated = await prismaClient.folder.update({
      where: { id },
      data: {
        name: dto.name,
        color: dto.color,
        icon: dto.icon,
        isLocked: dto.isLocked,
        pinCode: dto.pinCode,
        sortOrder: dto.sortOrder,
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
      action: `${ctx.source}.folder.${verb}`,
      resourceType: 'folder',
      resourceId: id,
      oldState: existing,
      newState: stripUndefined({ ...dto }),
      fields: FOLDER_AUDIT_FIELDS,
      metadata: stripUndefined({ version: nextVersion }),
    });

    return updated;
  }

  /**
   * Soft deletes a folder.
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
   * Reusable Last-Write-Wins (LWW) upsert for folders with partial patching and versioning.
   * Strictly reads entity properties from `f.changes`.
   */
  async upsertWithLww(
    userId: string,
    f: FolderMutationPayload,
    deviceId?: string,
    prismaClient: Prisma.TransactionClient | PrismaService = this.prisma,
  ): Promise<LwwUpsertResult<'folderId'>> {
    const existing = await prismaClient.folder.findUnique({
      where: { id: f.id },
      select: {
        userId: true,
        name: true,
        color: true,
        icon: true,
        isLocked: true,
        pinCode: true,
        sortOrder: true,
        version: true,
        updatedAt: true,
        deletedAt: true,
      },
    });

    if (existing && existing.userId !== userId) {
      this.logger.warn(
        `LWW: Unauthorized folder mutation attempt for ${f.id} by user ${userId}`,
      );
      return {
        applied: false,
        folderId: f.id,
        rejected: {
          code: 'UNAUTHORIZED',
          reason: 'Unauthorized folder mutation',
          retryable: false,
        },
      };
    }

    const { clientUpdatedAt, skip } = evaluateLww(
      f.updatedAt,
      f.action,
      existing,
    );
    if (skip) {
      this.logger.debug(
        `LWW: Skipping stale/duplicate folder mutation for ${f.id} (client: ${f.updatedAt}, server: ${existing!.updatedAt.toISOString()})`,
      );
      return { applied: false, folderId: f.id };
    }

    const nextVersion = Math.max((existing?.version ?? 0) + 1, f.version ?? 1);
    const syncCtx: MutationContext = {
      source: 'sync',
      isSystem: true,
      deviceId,
      mutationId: f.mutationId,
    };

    const parsedDeletedAt =
      f.changes.deletedAt !== undefined
        ? f.changes.deletedAt
          ? new Date(f.changes.deletedAt)
          : null
        : undefined;
    const parsedCreatedAt = f.changes.createdAt
      ? new Date(f.changes.createdAt)
      : undefined;

    if (existing) {
      await this.update(
        userId,
        f.id,
        stripUndefined({
          name: f.changes.name,
          color: f.changes.color,
          icon: f.changes.icon,
          isLocked: f.changes.isLocked,
          pinCode: f.changes.pinCode ?? undefined,
          sortOrder: f.changes.sortOrder,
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
          id: f.id,
          name: f.changes.name ?? '',
          color: f.changes.color ?? DEFAULT_FOLDER_COLOR,
          icon: f.changes.icon ?? 'folder',
          isLocked: f.changes.isLocked ?? false,
          pinCode: f.changes.pinCode ?? undefined,
          sortOrder: f.changes.sortOrder ?? 0,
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
      `[LWW:Folder:Applied] id=${f.id} action=${f.action} version=${nextVersion} isExisting=${!!existing}`,
    );

    return { applied: true, folderId: f.id };
  }
}
