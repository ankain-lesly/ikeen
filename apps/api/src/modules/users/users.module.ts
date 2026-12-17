import { Module } from '@nestjs/common';
import { UsersController } from './users.controller.js';
import { UserSettingsController } from './user-settings.controller.js';
import { UsersService } from './users.service.js';

@Module({
  controllers: [UsersController, UserSettingsController],
  providers: [UsersService],
  exports: [UsersService],
})
export class UsersModule {}
