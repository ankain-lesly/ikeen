import { Module } from '@nestjs/common';
import { NotesModule } from '../notes/notes.module.js';
import {
  NoteSharesController,
  PublicSharesController,
} from './shares.controller.js';
import { SharesService } from './shares.service.js';
import { PublicShareRateLimitGuard } from './public-share-rate-limit.guard.js';

@Module({
  imports: [NotesModule],
  controllers: [NoteSharesController, PublicSharesController],
  providers: [SharesService, PublicShareRateLimitGuard],
  exports: [SharesService],
})
export class SharesModule {}
