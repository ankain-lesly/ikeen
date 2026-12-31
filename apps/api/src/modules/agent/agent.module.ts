import { Module, forwardRef } from '@nestjs/common';
import { PrismaModule } from '../../prisma/prisma.module.js';
import { AblyModule } from '../ably/ably.module.js';
import { AgentController } from './agent.controller.js';
import { AgentRateLimitGuard } from './agent-rate-limit.guard.js';
import { AgentService } from './agent.service.js';
import { AgentProviderService } from './agent-provider.service.js';
import { ChatPersistenceService } from './chat-persistence.service.js';
import { ComposioService } from './composio.service.js';
import { WebResearchService } from './web-research.service.js';

import { NotesModule } from '../notes/notes.module.js';
import { FoldersModule } from '../folders/folders.module.js';
import { RemindersModule } from '../reminders/reminders.module.js';
import { MediaModule } from '../media/media.module.js';
import { JobsModule } from '../jobs/jobs.module.js';

@Module({
  imports: [
    PrismaModule,
    AblyModule,
    NotesModule,
    FoldersModule,
    RemindersModule,
    MediaModule,
    forwardRef(() => JobsModule),
  ],
  controllers: [AgentController],
  providers: [
    AgentService,
    AgentProviderService,
    AgentRateLimitGuard,
    ChatPersistenceService,
    ComposioService,
    WebResearchService,
  ],
  exports: [AgentService, ChatPersistenceService],
})
export class AgentModule {}
