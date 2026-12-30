import { tool } from 'ai';
import { z } from 'zod';

const clarifyingQuestionSchema = z.object({
  id: z.string().min(1).describe('Short unique key for this question (e.g. "time", "focus")'),
  question: z.string().min(1).max(160).describe('Short, clear question shown as the sheet title'),
  options: z
    .array(z.string().min(1).max(80))
    .min(2)
    .max(5)
    .describe('2-5 concise selectable answer choices'),
  multiSelect: z
    .boolean()
    .optional()
    .describe('Allow picking multiple options (default false)'),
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
        'Present 1-4 focused multiple-choice clarifying questions in a native bottom sheet whenever essential details are missing (such as schedule time, recurrence, focus areas, or preferences). Use this instead of asking a wall of text questions.',
      inputSchema: z.object({
        questions: z.array(clarifyingQuestionSchema).min(1).max(4),
      }),
    }),
  };
}
