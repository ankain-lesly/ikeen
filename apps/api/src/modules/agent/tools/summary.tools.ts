import { tool } from 'ai';
import { z } from 'zod';
import type { NotesToolService } from '../../notes/notes-tool.service.js';
import {
  ikeenAgentCallOptionsSchema as baseContextSchema,
  optionalId,
  optionalNullable,
} from '../call-options.js';

export const summarizeKnowledgeInputSchema = z
  .object({
    folderId: optionalId.describe(
      'Folder id to pull notes from. Omit when using noteIds. Do not pass null.',
    ),
    noteIds: optionalNullable(z.array(z.string())).describe(
      'Specific note UUIDs to synthesize',
    ),
    focus: optionalNullable(z.string()).describe(
      'Specific aspect to focus synthesis on (e.g. action items, timeline, decisions)',
    ),
  })
  .refine(
    (value) => Boolean(value.folderId) || (value.noteIds && value.noteIds.length > 0),
    {
      message: 'Provide folderId or a non-empty noteIds list.',
    },
  );

export function createSummaryTools({
  notesToolService,
}: {
  notesToolService: NotesToolService;
}) {
  const summarizeKnowledge = tool({
    description:
      'Load notes from a folder or a specific set of note IDs to analyze, cross-reference, and generate a synthesized summary or action checklist. Requires folderId or noteIds.',
    contextSchema: baseContextSchema,
    inputSchema: summarizeKnowledgeInputSchema,
    execute: async ({ folderId, noteIds, focus }, { context }) =>
      notesToolService.summarizeKnowledge(context.userId, {
        folderId,
        noteIds,
        focus,
      }),
  });

  return {
    summarizeKnowledge,
  };
}
