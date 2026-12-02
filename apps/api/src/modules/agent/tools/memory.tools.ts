import { tool } from 'ai';
import { z } from 'zod';
import type { ChatPersistenceService } from '../chat-persistence.service.js';
import {
  defaultNullable,
  ikeenAgentCallOptionsSchema as baseContextSchema,
  toolFailure,
} from '../call-options.js';

export const MEMORY_CATEGORIES = [
  'PREFERENCE',
  'GOAL',
  'HABIT',
  'BREAKTHROUGH',
  'FEEDBACK',
] as const;

export function createMemoryTools({
  chatPersistence,
}: {
  chatPersistence: ChatPersistenceService;
}) {
  const recordMemory = tool({
    description:
      'Autonomously persist a valuable insight, preference, enduring goal, or breakthrough about the user to maintain continuity.',
    contextSchema: baseContextSchema,
    inputSchema: z.object({
      category: z
        .enum(MEMORY_CATEGORIES)
        .describe(
          'Category: PREFERENCE | GOAL | HABIT | BREAKTHROUGH | FEEDBACK',
        ),
      description: z
        .string()
        .trim()
        .min(3)
        .describe(
          'Specific, concise summary of the insight, preference, or goal',
        ),
      importance: defaultNullable(z.number().int().min(1).max(5), 3).describe(
        'Importance level: 1 = minor note, 3 = helpful insight, 5 = critical foundational goal/preference',
      ),
    }),
    execute: async ({ category, description, importance }, { context }) => {
      try {
        const entry = await chatPersistence.saveMemoryRecord({
          userId: context.userId,
          conversationId: context.conversationId,
          category,
          description,
          importance,
        });

        return {
          ok: true,
          memoryId: entry.id,
          category,
          importance: entry.importance,
        };
      } catch {
        return toolFailure();
      }
    },
  });

  return {
    recordMemory,
  };
}
