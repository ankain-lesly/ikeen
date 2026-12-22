import {
  Injectable,
  Logger,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import type { z } from 'zod';
import { DEFAULT_FOLDER_COLOR } from '@repo/utils/constants';
import {
  buildToolMutationContext,
  type MutationContext,
} from '../audit/audit.types.js';
import { PushNotificationService } from '../notifications/push-notification.service.js';
import { toolFailure } from '../agent/call-options.js';
import { NotesService } from '../notes/notes.service.js';
import type { ToolExecutionOptions } from '../notes/notes-tool.service.js';
import { FoldersService } from './folders.service.js';
import type {
  createFolderDef,
  listFoldersDef,
  organizeNoteDef,
  updateFolderDef,
} from './folders.tool-definitions.js';

@Injectable()
export class FoldersToolService {
  private readonly logger = new Logger(FoldersToolService.name);

  constructor(
    private readonly foldersService: FoldersService,
    private readonly notesService: NotesService,
    @Optional() private readonly pushService?: PushNotificationService,
  ) {}

  private toCtx(
    userId: string,
    options?: ToolExecutionOptions,
    overrides?: Partial<MutationContext>,
  ): MutationContext {
    return buildToolMutationContext(userId, options, overrides);
  }

  async listFolders(
    userId: string,
    { query, limit }: z.input<typeof listFoldersDef.inputSchema> = {},
  ) {
    try {
      const trimmedQuery = query?.trim();
      const folders = await this.foldersService.searchFolders(userId, {
        query: trimmedQuery,
        limit,
      });

      return {
        ok: true,
        count: folders.length,
        matched: trimmedQuery ? folders.length > 0 : true,
        ...(trimmedQuery && folders.length === 0
          ? {
              hint: `No folder named "${trimmedQuery}"; call listFolders without query to list all folders.`,
            }
          : {}),
        folders: folders.map((f) => ({
          id: f.id,
          name: f.name,
          color: f.color,
          icon: f.icon,
          isLocked: f.isLocked,
          noteCount: f._count.notes,
        })),
      };
    } catch (err) {
      this.logger.error(`Error in listFolders for user ${userId}:`, err);
      return toolFailure();
    }
  }

  async createFolder(
    userId: string,
    { name, color, icon }: z.input<typeof createFolderDef.inputSchema>,
    options?: ToolExecutionOptions,
  ) {
    try {
      const trimmedName = name.trim();
      const existing = await this.foldersService.findByName(
        userId,
        trimmedName,
      );

      if (existing) {
        return {
          ok: true,
          folder: {
            id: existing.id,
            name: existing.name,
            color: existing.color,
            icon: existing.icon,
          },
          folderId: existing.id,
          name: existing.name,
          alreadyExisted: true,
        };
      }

      const folder = await this.foldersService.create(
        userId,
        {
          name: trimmedName,
          color: color ?? DEFAULT_FOLDER_COLOR,
          icon: icon ?? 'folder',
        },
        {
          ctx: this.toCtx(userId, options, {
            severity: 'WARN',
            details: `Created folder "${trimmedName}"`,
          }),
        },
      );

      if (this.pushService) {
        const source = options?.source ?? 'agent';
        await this.pushService
          .sendAgentEntityCreatedPush(userId, {
            entity: 'folder',
            entityId: folder.id,
            title:
              source === 'mcp'
                ? 'New Folder from MCP'
                : 'New Folder from AI Assistant',
            body: `Created folder "${folder.name}"`,
            source,
            data: {
              folderId: folder.id,
            },
          })
          .catch((err) => {
            this.logger.warn(
              `Failed to dispatch creation push notification for folder ${folder.id}:`,
              err,
            );
          });
      }

      return {
        ok: true,
        folder: {
          id: folder.id,
          name: folder.name,
          color: folder.color,
          icon: folder.icon,
        },
        folderId: folder.id,
        name: folder.name,
      };
    } catch (err) {
      this.logger.error(`Error in createFolder for user ${userId}:`, err);
      return toolFailure();
    }
  }

  async updateFolder(
    userId: string,
    {
      folderId,
      name,
      color,
      icon,
      sortOrder,
    }: z.input<typeof updateFolderDef.inputSchema>,
    options?: ToolExecutionOptions,
  ) {
    try {
      const updated = await this.foldersService.update(
        userId,
        folderId,
        {
          name: name ? name.trim() : undefined,
          color: color || undefined,
          icon: icon || undefined,
          sortOrder: sortOrder ?? undefined,
        },
        {
          ctx: this.toCtx(userId, options, {
            details: `Updated folder ${folderId}`,
          }),
        },
      );

      return {
        ok: true,
        folder: {
          id: updated.id,
          name: updated.name,
          color: updated.color,
          icon: updated.icon,
          sortOrder: updated.sortOrder,
        },
        folderId: updated.id,
        name: updated.name,
      };
    } catch (err) {
      if (err instanceof NotFoundException) {
        return { ok: false, error: 'Folder not found.' };
      }
      this.logger.error(`Error in updateFolder for user ${userId}:`, err);
      return toolFailure();
    }
  }

  async organizeNote(
    userId: string,
    { noteId, folderId, tags }: z.input<typeof organizeNoteDef.inputSchema>,
    options?: ToolExecutionOptions,
  ) {
    try {
      let folderName: string | null = null;
      if (folderId) {
        try {
          const targetFolder = await this.foldersService.findOne(
            userId,
            folderId,
          );
          folderName = targetFolder.name;
        } catch (err) {
          if (err instanceof NotFoundException) {
            return { ok: false, error: 'Target folder does not exist.' };
          }
          throw err;
        }
      }

      const note = await this.notesService.update(
        userId,
        noteId,
        {
          folderId,
          tags: tags ?? undefined,
        },
        {
          ctx: this.toCtx(userId, options, {
            severity: 'WARN',
            details: `Organized note ${noteId}`,
          }),
        },
      );

      return {
        ok: true,
        noteId: note.id,
        title: note.title,
        folderId: note.folderId,
        folderName,
        tags: note.tags,
      };
    } catch (err) {
      if (err instanceof NotFoundException) {
        return { ok: false, error: 'Note not found.' };
      }
      this.logger.error(`Error in organizeNote for user ${userId}:`, err);
      return toolFailure();
    }
  }
}
