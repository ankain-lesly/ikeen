import { tool } from 'ai';
import { z } from 'zod';

const clarifyingQuestionSchema = z.object({
  id: z
    .string()
    .min(1)
    .describe('Short unique key for this question (e.g. "time", "recurrence", "topics", "level")'),
  question: z
    .string()
    .min(1)
    .max(160)
    .describe(
      'Short, single-focus question shown as the sheet title (ideally ≤12 words; never combine two questions into one)',
    ),
  options: z
    .array(z.string().min(1).max(80))
    .min(2)
    .max(5)
    .describe(
      '2-5 concise, concrete, distinct choices tailored to the request (e.g. "7:00 AM", "8:30 AM", "6:00 PM" instead of vague labels). Never add "Other", "Custom", or "Skip" — the sheet renders those automatically.',
    ),
  multiSelect: z
    .boolean()
    .describe(
      'Set true when multiple choices can apply (e.g. topics, focus areas, categories, days of week, goals). Set false for mutually exclusive single choices (e.g. time of day, recurrence, depth, skill level).',
    ),
  allowCustom: z
    .boolean()
    .optional()
    .describe(
      'Allow free-text "Type your own" input in the sheet (default true; set false only for strict closed choices).',
    ),
  skippable: z
    .boolean()
    .optional()
    .describe(
      'Allow skipping this step (default true; set false for essential blockers like schedule time).',
    ),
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
        'Present 1-4 focused clarifying questions one step at a time in a native bottom sheet when essential details are missing or ambiguous. Before calling: (1) audit what the user already provided or what is in memory—never re-ask known details; (2) identify only the highest-impact unknowns, ordered from core requirement (e.g. time, recurrence) to preference (e.g. topics, tone); (3) craft concrete, mutually distinct options without "Other"/"Skip" (handled natively by the sheet) and pick multiSelect/skippable accurately. Skip calling this if the user already gave a complete, self-contained request.',
      inputSchema: z.object({
        questions: z.array(clarifyingQuestionSchema).min(1).max(4),
      }),
    }),
  };
}
