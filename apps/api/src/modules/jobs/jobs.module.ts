import { Module, forwardRef } from '@nestjs/common';
import { PrismaModule } from '../../prisma/prisma.module.js';
import { NotificationsModule } from '../notifications/notifications.module.js';
import { AgentModule } from '../agent/agent.module.js';
import { JobsController } from './jobs.controller.js';
import { JobsService } from './jobs.service.js';
import { QStashSignatureGuard } from './qstash-signature.guard.js';
import { QStashService } from './qstash.service.js';

@Module({
  imports: [
    PrismaModule,
    NotificationsModule,
    forwardRef(() => AgentModule),
  ],
  controllers: [JobsController],
  providers: [JobsService, QStashService, QStashSignatureGuard],
  exports: [JobsService],
})
export class JobsModule {}
