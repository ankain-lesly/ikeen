import {
  Injectable,
  Logger,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import type { z } from 'zod';
import {
  buildToolMutationContext,
  type MutationContext,
} from '../audit/audit.types.js';
import { PushNotificationService } from '../notifications/push-notification.service.js';
import { toolFailure } from '../agent/call-options.js';
import type { ToolExecutionOptions } from '../notes/notes-tool.service.js';
import { RemindersService } from './reminders.service.js';
import type {
  cancelReminderDef,
  completeReminderDef,
  listRemindersDef,
  setReminderDef,
} from './reminders.tool-definitions.js';

@Injectable()
export class RemindersToolService {
  private readonly logger = new Logger(RemindersToolService.name);

  constructor(
    private readonly remindersService: RemindersService,
    @Optional() private readonly pushService?: PushNotificationService,
  ) {}

  private toCtx(
    userId: string,
    options?: ToolExecutionOptions,
    overrides?: Partial<MutationContext>,
  ): MutationContext {
    return buildToolMutationContext(userId, options, overrides);
  }

  async setReminder(
    userId: string,
    args: z.infer<typeof setReminderDef.inputSchema>,
    options?: ToolExecutionOptions,
  ) {
    const results: Array<{
      action: 'created' | 'updated';
      id: string;
      noteId: string | null;
      noteTitle: string;
      title: string;
      dueAt: string;
      repeat: string;
      repeatInterval: number | null;
      maxRepeats: number | null;
      repeatCount: number;
      isCompleted: boolean;
    }> = [];
    const errors: Array<{ noteId: string; error: string }> = [];

    const parsedItems = args.reminders.map((item) => ({
      item,
      dueAtDate: new Date(item.dueAt),
    }));
    const invalid = parsedItems.find((p) => isNaN(p.dueAtDate.getTime()));
    if (invalid) {
      return toolFailure(
        `Invalid dueAt timestamp "${invalid.item.dueAt}". Please provide a valid ISO 8601 string.`,
        'INVALID_TIMESTAMP',
      );
    }

    for (const { item, dueAtDate } of parsedItems) {
      try {
        const { action, reminder, noteTitle, noteImageUrl } =
          await this.remindersService.setForNote(
            userId,
            {
              reminderId: item.reminderId,
              noteId: item.noteId,
              title: item.title,
              dueAt: dueAtDate,
              repeat: item.repeat,
              repeatInterval: item.repeatInterval,
              maxRepeats: item.maxRepeats,
            },
            this.toCtx(userId, options),
          );

        if (action === 'created' && this.pushService) {
          const source = options?.source ?? 'agent';
          void this.pushService
            .sendAgentEntityCreatedPush(userId, {
              entity: 'reminder',
              entityId: reminder.id,
              title:
                source === 'mcp'
                  ? 'New Reminder from MCP'
                  : 'New Reminder from AI Assistant',
              body: `Scheduled reminder for "${noteTitle || 'Note'}" on ${dueAtDate.toLocaleDateString()}`,
              source,
              imageUrl: noteImageUrl,
              data: {
                reminderId: reminder.id,
                noteId: reminder.noteId,
                dueAt: reminder.dueAt.toISOString(),
              },
            })
            .catch((err) => {
              this.logger.warn(
                `Failed to dispatch creation push notification for reminder ${reminder.id}:`,
                err,
              );
            });
        }

        results.push({
          action,
          id: reminder.id,
          noteId: reminder.noteId,
          noteTitle,
          title: reminder.title,
          dueAt: reminder.dueAt.toISOString(),
          repeat: reminder.repeat,
          repeatInterval: reminder.repeatInterval,
          maxRepeats: reminder.maxRepeats,
          repeatCount: reminder.repeatCount,
          isCompleted: reminder.isCompleted,
        });
      } catch (err) {
        if (err instanceof NotFoundException) {
          errors.push({
            noteId: item.noteId,
            error: `Note with id "${item.noteId}" not found or does not belong to user.`,
          });
          continue;
        }
        this.logger.error(`Error in setReminder for user ${userId}:`, err);
        errors.push({
          noteId: item.noteId,
          error: 'Failed to schedule reminder.',
        });
      }
    }

    if (results.length === 0) {
      return toolFailure(errors[0]?.error);
    }

    return {
      ok: true,
      count: results.length,
      reminders: results,
      ...(errors.length > 0 ? { errors } : {}),
    };
  }

  async listReminders(
    userId: string,
    args: z.infer<typeof listRemindersDef.inputSchema>,
  ) {
    const items = await this.remindersService.list(userId, {
      noteId: args.noteId,
      includeCompleted: args.includeCompleted,
      upcomingOnly: args.upcomingOnly,
      limit: args.limit,
    });

    return {
      ok: true,
      count: items.length,
      reminders: items.map((r) => ({
        id: r.id,
        noteId: r.noteId,
        noteTitle: r.note?.title ?? null,
        title: r.title,
        dueAt: r.dueAt.toISOString(),
        repeat: r.repeat,
        repeatInterval: r.repeatInterval,
        maxRepeats: r.maxRepeats,
        repeatCount: r.repeatCount,
        isCompleted: r.isCompleted,
        createdAt: r.createdAt.toISOString(),
      })),
    };
  }

  async completeReminder(
    userId: string,
    args: z.infer<typeof completeReminderDef.inputSchema>,
    options?: ToolExecutionOptions,
  ) {
    try {
      const isCompleted = args.isCompleted ?? true;
      const updated = await this.remindersService.setCompleted(
        userId,
        args.reminderId,
        isCompleted,
        this.toCtx(userId, options),
      );

      return {
        ok: true,
        reminderId: updated.id,
        isCompleted: updated.isCompleted,
      };
    } catch (err) {
      if (err instanceof NotFoundException) {
        return toolFailure(
          `Reminder with id "${args.reminderId}" not found or does not belong to user.`,
          'REMINDER_NOT_FOUND',
        );
      }
      this.logger.error(`Error in completeReminder for user ${userId}:`, err);
      return toolFailure();
    }
  }

  async cancelReminder(
    userId: string,
    args: z.infer<typeof cancelReminderDef.inputSchema>,
    options?: ToolExecutionOptions,
  ) {
    try {
      const result = await this.remindersService.softDelete(
        userId,
        args.reminderId,
        this.toCtx(userId, options, { severity: 'WARN' }),
      );

      return {
        ok: true,
        cancelled: true,
        reminderId: result.id,
      };
    } catch (err) {
      if (err instanceof NotFoundException) {
        return toolFailure(
          `Reminder with id "${args.reminderId}" not found or does not belong to user.`,
          'REMINDER_NOT_FOUND',
        );
      }
      this.logger.error(`Error in cancelReminder for user ${userId}:`, err);
      return toolFailure();
    }
  }
}
