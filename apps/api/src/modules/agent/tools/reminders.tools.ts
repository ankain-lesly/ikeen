import { tool } from 'ai';
import type { RemindersToolService } from '../../reminders/reminders-tool.service.js';
import { ikeenAgentCallOptionsSchema as contextSchema } from '../call-options.js';
import {
  cancelReminderDef,
  completeReminderDef,
  listRemindersDef,
  setReminderDef,
} from '../../reminders/reminders.tool-definitions.js';

const agentOpts = (conversationId: string) => ({
  conversationId,
  source: 'agent' as const,
});

export function createReminderTools({
  remindersToolService: svc,
}: {
  remindersToolService: RemindersToolService;
}) {

  return {
    setReminder: tool({
      ...setReminderDef,
      contextSchema,
      execute: (args, { context }) =>
        svc.setReminder(context.userId, args, agentOpts(context.conversationId)),
    }),
    listReminders: tool({
      ...listRemindersDef,
      contextSchema,
      execute: (args, { context }) => svc.listReminders(context.userId, args),
    }),
    completeReminder: tool({
      ...completeReminderDef,
      contextSchema,
      execute: (args, { context }) =>
        svc.completeReminder(
          context.userId,
          args,
          agentOpts(context.conversationId),
        ),
    }),
    cancelReminder: tool({
      ...cancelReminderDef,
      contextSchema,
      execute: (args, { context }) =>
        svc.cancelReminder(
          context.userId,
          args,
          agentOpts(context.conversationId),
        ),
    }),
  };
}
