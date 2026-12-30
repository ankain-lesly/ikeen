import {
  Injectable,
  Logger,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import type { z } from 'zod';
import {
  buildToolMutationContext,
  type MutationContext,
} from '../audit/audit.types.js';
import { PushNotificationService } from '../notifications/push-notification.service.js';
import { toolFailure } from '../agent/call-options.js';
import { NotesService } from './notes.service.js';
import { parseBlockMarkdown } from './block-markdown.parser.js';
import {
  extractFirstNoteImageUrl,
  parseStoredList,
  packServerBlockContent,
} from './block-content.codec.js';
import type {
  addBlockDef,
  archiveNoteDef,
  attachImageDef,
  createNoteDef,
  deleteBlockDef,
  deleteNoteDef,
  getNoteDetailsDef,
  listRecentNotesDef,
  pinNoteDef,
  searchNotesDef,
  updateBlockDef,
  updateNoteDef,
} from './notes.tool-definitions.js';

export interface ToolExecutionOptions {
  conversationId?: string;
  source?: 'agent' | 'mcp';
  clientId?: string;
  apiKey?: {
    id: string;
    name: string;
    keyPrefix: string;
  };
}

function previewText(text: string, max = 280) {
  const trimmed = text.trim();
  if (trimmed.length <= max) return trimmed;
  return `${trimmed.slice(0, max)}… [truncated]`;
}

function mapDiscoveryNote(note: {
  id: string;
  title: string;
  content: string;
  tags: string[];
  folderId: string | null;
  isPinned: boolean;
  isArchived: boolean;
  updatedAt: Date;
  folder: { name: string } | null;
}) {
  const isTruncated = note.content.trim().length > 280;
  return {
    id: note.id,
    title: note.title,
    content: previewText(note.content, 280),
    isTruncated,
    tags: note.tags,
    folderId: note.folderId,
    folderName: note.folder?.name ?? null,
    isPinned: note.isPinned,
    isArchived: note.isArchived,
    updatedAt: note.updatedAt,
  };
}

@Injectable()
export class NotesToolService {
  private readonly logger = new Logger(NotesToolService.name);

  constructor(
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

  async searchNotes(
    userId: string,
    {
      query,
      folderId,
      limit,
      includeArchived,
    }: z.input<typeof searchNotesDef.inputSchema>,
  ) {
    try {
      const notes = await this.notesService.searchNotes(userId, {
        query,
        folderId,
        limit,
        includeArchived,
      });

      return {
        ok: true,
        count: notes.length,
        notes: notes.map(mapDiscoveryNote),
      };
    } catch (err) {
      this.logger.error(`Error in searchNotes for user ${userId}:`, err);
      return toolFailure();
    }
  }

  async getNoteDetails(
    userId: string,
    { noteId }: z.input<typeof getNoteDetailsDef.inputSchema>,
  ) {
    try {
      const note = await this.notesService.findNoteWithDetails(userId, noteId);

      return {
        ok: true as const,
        note: {
          id: note.id,
          title: note.title,
          content: note.content,
          blocks: note.blocks,
          tags: note.tags,
          folder: note.folder,
          isPinned: note.isPinned,
          isArchived: note.isArchived,
          version: note.version,
          updatedAt: note.updatedAt,
        },
      };
    } catch (err) {
      if (err instanceof NotFoundException) {
        return { ok: false as const, error: 'Note not found or deleted.' };
      }
      this.logger.error(`Error in getNoteDetails for user ${userId}:`, err);
      return toolFailure();
    }
  }

  async listRecentNotes(
    userId: string,
    {
      limit,
      pinnedOnly,
      includeArchived,
    }: z.input<typeof listRecentNotesDef.inputSchema> = {},
  ) {
    try {
      const notes = await this.notesService.listRecentNotes(userId, {
        limit,
        pinnedOnly,
        includeArchived,
      });

      return {
        ok: true,
        count: notes.length,
        notes: notes.map(mapDiscoveryNote),
      };
    } catch (err) {
      this.logger.error(`Error in listRecentNotes for user ${userId}:`, err);
      return toolFailure();
    }
  }

  async createNote(
    userId: string,
    {
      title,
      content,
      blocks,
      folderId,
      tags,
    }: z.input<typeof createNoteDef.inputSchema>,
    options?: ToolExecutionOptions,
  ) {
    try {
      const parsedBlocks = (blocks || []).map((b) => parseBlockMarkdown(b));
      const trimmedTitle = title.trim();

      const note = await this.notesService.create(
        userId,
        {
          title: trimmedTitle,
          content: content ? content.trim() : '',
          folderId: folderId || null,
          tags: tags ?? [],
          blocks: parsedBlocks,
        },
        {
          ctx: this.toCtx(userId, options, {
            details: `Created note "${trimmedTitle}"${parsedBlocks.length > 0 ? ` with ${parsedBlocks.length} blocks` : ''}`,
          }),
        },
      );

      const warning =
        folderId && !note.folderId
          ? 'Folder not found; saved at root'
          : undefined;

      if (this.pushService) {
        const source = options?.source ?? 'agent';
        const imageUrl = extractFirstNoteImageUrl(parsedBlocks);
        void this.pushService
          .sendAgentEntityCreatedPush(userId, {
            entity: 'note',
            entityId: note.id,
            title:
              source === 'mcp'
                ? 'New Note from MCP'
                : 'New Note from AI Assistant',
            body: note.title
              ? `Created note: "${note.title}"`
              : 'Created a new note',
            source,
            imageUrl,
            data: {
              noteId: note.id,
              folderId: note.folderId,
            },
          })
          .catch((err) => {
            this.logger.warn(
              `Failed to dispatch creation push notification for note ${note.id}:`,
              err,
            );
          });
      }

      return {
        ok: true as const,
        note: {
          id: note.id,
          title: note.title,
          folderId: note.folderId,
          blocksCount: parsedBlocks.length,
        },
        noteId: note.id,
        title: note.title,
        folderId: note.folderId,
        tags: note.tags,
        blocksCount: parsedBlocks.length,
        createdAt: note.createdAt,
        ...(warning ? { warning } : {}),
      };
    } catch (err) {
      this.logger.error(`Error in createNote for user ${userId}:`, err);
      return toolFailure();
    }
  }

  async addBlock(
    userId: string,
    {
      noteId,
      type,
      markdown,
      header,
      footer,
      position,
    }: z.input<typeof addBlockDef.inputSchema>,
    options?: ToolExecutionOptions,
  ) {
    try {
      const parsed = parseBlockMarkdown({ type, markdown, header, footer });
      const result = await this.notesService.addBlock(
        userId,
        noteId,
        {
          type: parsed.type,
          content: parsed.content,
          position,
        },
        this.toCtx(userId, options, {
          details: `Added ${parsed.type} block to note ${noteId}`,
        }),
      );

      return {
        ok: true as const,
        noteId,
        blockId: result.blockId,
        type: result.type,
        position: result.position,
      };
    } catch (err) {
      if (err instanceof NotFoundException) {
        return { ok: false as const, error: 'Note not found or deleted.' };
      }
      this.logger.error(`Error in addBlock for user ${userId}:`, err);
      return toolFailure();
    }
  }

  async updateBlock(
    userId: string,
    {
      noteId,
      blockId,
      markdown,
      header,
      footer,
      checklistPatch,
    }: z.input<typeof updateBlockDef.inputSchema>,
    options?: ToolExecutionOptions,
  ) {
    try {
      const { note: existingNote, block: existingBlock } =
        await this.notesService.findActiveBlock(userId, noteId, blockId);

      let updatedContent: unknown = existingBlock.content;
      let updatedType = existingBlock.type as 'text' | 'list' | 'media';

      if (checklistPatch) {
        if (existingBlock.type !== 'list') {
          return {
            ok: false as const,
            error: 'checklistPatch can only be applied to list blocks.',
          };
        }

        const stored = parseStoredList(existingBlock.content);
        const items = [...stored.content];

        if (checklistPatch.toggleItemText) {
          const needle = checklistPatch.toggleItemText.trim().toLowerCase();
          const targetItem = items.find((item) =>
            item.content.toLowerCase().includes(needle),
          );
          if (!targetItem) {
            return {
              ok: false as const,
              error: `No checklist item matching "${checklistPatch.toggleItemText}" found.`,
            };
          }
          targetItem.checked =
            checklistPatch.setChecked != null
              ? checklistPatch.setChecked
              : !targetItem.checked;
        }

        if (
          checklistPatch.appendItems &&
          checklistPatch.appendItems.length > 0
        ) {
          for (const text of checklistPatch.appendItems) {
            if (text.trim()) {
              items.push({
                id: randomUUID(),
                content: text.trim(),
                checked: false,
              });
            }
          }
        }

        const nextHeader = header != null ? header.trim() : stored.header;
        const nextFooter = footer != null ? footer.trim() : stored.footer;
        updatedContent = packServerBlockContent(
          'list',
          {
            content: items,
            header: nextHeader,
            footer: nextFooter,
            listType: stored.listType,
          },
          existingBlock.content,
        );
      } else if (markdown != null) {
        const parsed = parseBlockMarkdown({
          type: existingBlock.type as 'text' | 'list',
          markdown,
          header: header ?? undefined,
          footer: footer ?? undefined,
        });
        updatedContent = parsed.content;
        updatedType = parsed.type;
      } else if (
        (header != null || footer != null) &&
        existingBlock.type === 'list'
      ) {
        const stored = parseStoredList(existingBlock.content);
        const nextHeader = header != null ? header.trim() : stored.header;
        const nextFooter = footer != null ? footer.trim() : stored.footer;
        updatedContent = packServerBlockContent(
          'list',
          {
            header: nextHeader,
            footer: nextFooter,
            content: stored.content,
            listType: stored.listType,
          },
          existingBlock.content,
        );
      }

      await this.notesService.updateBlockContent(
        userId,
        noteId,
        blockId,
        { type: updatedType, content: updatedContent },
        this.toCtx(userId, options, {
          details: `Updated block ${blockId} in note "${existingNote.title}"`,
        }),
        existingBlock,
      );

      return {
        ok: true as const,
        noteId,
        blockId,
      };
    } catch (err) {
      if (err instanceof NotFoundException) {
        return {
          ok: false as const,
          error: err.message.includes('Block')
            ? 'Block not found.'
            : 'Note not found or deleted.',
        };
      }
      this.logger.error(`Error in updateBlock for user ${userId}:`, err);
      return toolFailure();
    }
  }

  async deleteBlock(
    userId: string,
    { noteId, blockId }: z.input<typeof deleteBlockDef.inputSchema>,
    options?: ToolExecutionOptions,
  ) {
    try {
      await this.notesService.softDeleteBlock(userId, noteId, blockId, {
        reindex: true,
        ctx: this.toCtx(userId, options, {
          severity: 'WARN',
          details: `Deleted block ${blockId} from note ${noteId}`,
        }),
      });

      return {
        ok: true as const,
        deleted: true,
        noteId,
        blockId,
      };
    } catch (err) {
      if (err instanceof NotFoundException) {
        return {
          ok: false as const,
          error: err.message.includes('Block')
            ? 'Block not found.'
            : 'Note not found or deleted.',
        };
      }
      this.logger.error(`Error in deleteBlock for user ${userId}:`, err);
      return toolFailure();
    }
  }

  async attachImage(
    userId: string,
    {
      noteId,
      images,
      createNewBlock,
    }: z.input<typeof attachImageDef.inputSchema>,
    options?: ToolExecutionOptions,
  ) {
    try {
      const result = await this.notesService.attachImagesToNote(
        userId,
        noteId,
        { images, createNewBlock },
        this.toCtx(userId, options, {
          details: `Attached image(s) to note ${noteId}`,
        }),
      );

      return {
        ok: true as const,
        ...result,
      };
    } catch (err) {
      if (err instanceof NotFoundException) {
        return { ok: false as const, error: 'Note not found or deleted.' };
      }
      this.logger.error(`Error in attachImage for user ${userId}:`, err);
      return toolFailure();
    }
  }

  async updateNote(
    userId: string,
    {
      noteId,
      title,
      content,
      appendContent,
      tags,
      confirm,
    }: z.input<typeof updateNoteDef.inputSchema>,
    options?: ToolExecutionOptions,
  ) {
    try {
      if (content != null && appendContent) {
        return {
          ok: false,
          error: 'Pass content or appendContent, not both.',
        };
      }

      const existing = await this.notesService.findOne(userId, noteId);

      const isReplace = content != null && content !== existing.content;
      if (isReplace && confirm !== true) {
        return {
          ok: false,
          needsConfirmation: true,
          preview: {
            title: existing.title,
            current: previewText(existing.content),
            proposed: previewText(content),
          },
          message:
            'This action will replace the entire note content. Call again with confirm: true to proceed.',
        };
      }

      const updatedContent =
        content != null
          ? content
          : appendContent
            ? `${existing.content}\n\n${appendContent.trim()}`
            : existing.content;

      const note = await this.notesService.update(
        userId,
        noteId,
        {
          title: title != null ? title.trim() : undefined,
          content: updatedContent,
          tags: tags ?? undefined,
        },
        {
          existing: existing as unknown as Record<string, unknown>,
          ctx: this.toCtx(userId, options, {
            severity: isReplace ? 'WARN' : 'INFO',
            details: isReplace
              ? `Replaced content of note "${title?.trim() ?? existing.title}"`
              : `Updated note "${title?.trim() ?? existing.title}"`,
          }),
        },
      );

      return {
        ok: true,
        noteId: note.id,
        title: note.title,
        tags: note.tags,
        version: note.version,
        updatedAt: note.updatedAt,
      };
    } catch (err) {
      if (err instanceof NotFoundException) {
        return { ok: false, error: 'Note not found or deleted.' };
      }
      this.logger.error(`Error in updateNote for user ${userId}:`, err);
      return toolFailure();
    }
  }

  async pinNote(
    userId: string,
    { noteId, isPinned }: z.input<typeof pinNoteDef.inputSchema>,
    options?: ToolExecutionOptions,
  ) {
    try {
      const targetPinned = isPinned ?? true;
      const note = await this.notesService.update(
        userId,
        noteId,
        { isPinned: targetPinned },
        {
          ctx: this.toCtx(userId, options, {
            details: `${targetPinned ? 'Pinned' : 'Unpinned'} note ${noteId}`,
          }),
        },
      );

      return {
        ok: true as const,
        note: { id: note.id, title: note.title, isPinned: note.isPinned },
      };
    } catch (err) {
      if (err instanceof NotFoundException) {
        return { ok: false as const, error: 'Note not found or deleted.' };
      }
      this.logger.error(`Error in pinNote for user ${userId}:`, err);
      return toolFailure();
    }
  }

  async archiveNote(
    userId: string,
    { noteId, isArchived }: z.input<typeof archiveNoteDef.inputSchema>,
    options?: ToolExecutionOptions,
  ) {
    try {
      const targetArchived = isArchived ?? true;
      const note = await this.notesService.update(
        userId,
        noteId,
        { isArchived: targetArchived },
        {
          ctx: this.toCtx(userId, options, {
            details: `${targetArchived ? 'Archived' : 'Restored'} note ${noteId}`,
          }),
        },
      );

      return {
        ok: true as const,
        note: { id: note.id, title: note.title, isArchived: note.isArchived },
      };
    } catch (err) {
      if (err instanceof NotFoundException) {
        return { ok: false as const, error: 'Note not found or deleted.' };
      }
      this.logger.error(`Error in archiveNote for user ${userId}:`, err);
      return toolFailure();
    }
  }

  async deleteNote(
    userId: string,
    { noteId, hardDelete }: z.input<typeof deleteNoteDef.inputSchema>,
    options?: ToolExecutionOptions,
  ) {
    try {
      const isHardDelete = hardDelete ?? false;
      const ctx = this.toCtx(userId, options, {
        severity: 'WARN',
        details: `${isHardDelete ? 'Permanently deleted' : 'Soft-deleted'} note ${noteId}`,
      });

      const deleted = isHardDelete
        ? await this.notesService.permanentDelete(userId, noteId, ctx)
        : await this.notesService.softDelete(userId, noteId, ctx);

      return {
        ok: true,
        noteId: deleted.id,
        title: deleted.title,
        deleted: true,
        hardDelete: isHardDelete,
      };
    } catch (err) {
      if (err instanceof NotFoundException) {
        return { ok: false as const, error: 'Note not found or already deleted.' };
      }
      this.logger.error(`Error in deleteNote for user ${userId}:`, err);
      return toolFailure();
    }
  }

  async summarizeKnowledge(
    userId: string,
    {
      folderId,
      noteIds,
      focus,
    }: {
      folderId?: string | null;
      noteIds?: string[] | null;
      focus?: string | null;
    },
  ) {
    const CONTENT_SLICE = 3000;
    try {
      const notes = await this.notesService.findNotesForSynthesis(userId, {
        folderId,
        noteIds,
        limit: 15,
      });

      if (notes.length === 0) {
        return { ok: false, error: 'No matching notes found to synthesize.' };
      }

      return {
        ok: true,
        focus: focus || 'General synthesis',
        notesCount: notes.length,
        notes: notes.map((n) => {
          const truncated = n.content.length > CONTENT_SLICE;
          return {
            id: n.id,
            title: n.title,
            tags: n.tags,
            content: truncated ? n.content.slice(0, CONTENT_SLICE) : n.content,
            truncated,
          };
        }),
      };
    } catch (err) {
      this.logger.error(
        `Error in summarizeKnowledge for user ${userId}:`,
        err,
      );
      return toolFailure();
    }
  }
}
