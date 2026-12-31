import type { WebResearchClient } from '../web-research.js';
import type { ChatPersistenceService } from '../chat-persistence.service.js';
import type { NotesToolService } from '../../notes/notes-tool.service.js';
import type { FoldersToolService } from '../../folders/folders-tool.service.js';
import type { RemindersToolService } from '../../reminders/reminders-tool.service.js';
import type { MediaService } from '../../media/media.service.js';
import type { JobsService } from '../../jobs/jobs.service.js';
import { createFolderTools } from './folders.tools.js';
import { createMemoryTools } from './memory.tools.js';
import { createNotesTools } from './notes.tools.js';
import { createReminderTools } from './reminders.tools.js';
import { createSummaryTools } from './summary.tools.js';
import { createWebTools } from './web.tools.js';
import { createImageTools } from './image.tools.js';
import { createInteractiveTools } from './interactive.tools.js';
import { createScheduleTools } from './schedules.tools.js';

export function createIkeenTools({
  chatPersistence,
  webResearch,
  notesToolService,
  foldersToolService,
  remindersToolService,
  mediaService,
  jobsService,
}: {
  chatPersistence: ChatPersistenceService;
  webResearch?: WebResearchClient;
  notesToolService: NotesToolService;
  foldersToolService: FoldersToolService;
  remindersToolService: RemindersToolService;
  mediaService?: MediaService;
  jobsService?: JobsService;
}) {
  const notesTools = createNotesTools({ notesToolService });
  const folderTools = createFolderTools({ foldersToolService });
  const reminderTools = createReminderTools({ remindersToolService });
  const memoryTools = createMemoryTools({ chatPersistence });
  const summaryTools = createSummaryTools({ notesToolService });
  const interactiveTools = createInteractiveTools();
  const webTools =
    webResearch?.isEnabled() === true
      ? createWebTools({ webResearch })
      : {};
  const imageTools = mediaService
    ? createImageTools({ mediaService })
    : {};
  const scheduleTools = jobsService
    ? createScheduleTools({ jobsService })
    : {};

  return {
    ...notesTools,
    ...folderTools,
    ...reminderTools,
    ...memoryTools,
    ...summaryTools,
    ...interactiveTools,
    ...webTools,
    ...imageTools,
    ...scheduleTools,
  };
}

export type IkeenTools = ReturnType<typeof createIkeenTools>;
