import { tool } from 'ai';
import { z } from 'zod';

const clarifyingQuestionSchema = z.object({
  id: z
    .string()
    .min(1)
    .describe('Short unique key for this question (e.g. "time", "topics", "level")'),
  question: z
    .string()
    .min(1)
    .max(160)
    .describe('Short, clear question shown as the sheet title'),
  options: z
    .array(z.string().min(1).max(80))
    .min(2)
    .max(5)
    .describe('2-5 concise selectable answer choices'),
  multiSelect: z
    .boolean()
    .describe(
      'Set true when multiple choices can apply (e.g. topics, focus areas, categories, days). Set false for mutually exclusive single choices (e.g. time of day, depth, skill level).',
    ),
  allowCustom: z
    .boolean()
    .optional()
    .describe('Allow free-text "Type your own" input (default true)'),
  skippable: z
    .boolean()
    .optional()
    .describe('Allow skipping this question (default true)'),
});

export function createInteractiveTools() {
  return {
    /**
     * Client-side interactive tool (no server `execute` handler).
     * Calling this pauses the stream so the mobile app renders ClarifyingQuestionSheet
     * and resumes the turn via `addToolOutput` with the user's structured answers.
     */
    askUserQuestions: tool({
      description:
        'Present 1-4 focused clarifying questions in a native bottom sheet ONLY when essential details are missing (e.g., schedule time, recurrence, or focus areas). Set multiSelect: true for multi-choice preference/topic questions and multiSelect: false for single-choice questions. Never call this when the user already provided a complete, self-contained request.',
      inputSchema: z.object({
        questions: z.array(clarifyingQuestionSchema).min(1).max(4),
      }),
    }),
  };
}
