import { Body, Controller, Get, Patch, Request, UseGuards } from '@nestjs/common';
import type { BackgroundSettings } from '@repo/types';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { UsersService } from './users.service.js';

interface AuthenticatedRequest {
  user: { id: string };
}

@Controller('users/me/settings')
@UseGuards(JwtAuthGuard)
export class UserSettingsController {
  constructor(private readonly usersService: UsersService) {}

  @Get()
  async getSettings(@Request() req: AuthenticatedRequest) {
    return this.usersService.getUserSettings(req.user.id);
  }

  @Patch()
  async updateSettings(
    @Request() req: AuthenticatedRequest,
    @Body() body: { background?: BackgroundSettings | null; updatedAt?: string },
  ) {
    return this.usersService.upsertUserSettings(
      req.user.id,
      { background: body?.background },
      body?.updatedAt,
    );
  }
}
