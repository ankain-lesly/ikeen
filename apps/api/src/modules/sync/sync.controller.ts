import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { SyncService } from './sync.service.js';
import { SyncPushDto } from './dto/sync-push.dto.js';
import { SyncPullDto } from './dto/sync-pull.dto.js';
import { CheckUpdatesQueryDto } from './dto/check-updates.dto.js';
import { UpdateAppReleaseConfigDto } from './dto/update-app-release-config.dto.js';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { AdminGuard } from '../auth/guards/admin.guard.js';

interface AuthenticatedRequest {
  user: {
    id: string;
    email: string;
  };
}

@Controller('sync')
export class SyncController {
  constructor(private readonly syncService: SyncService) {}

  @Get('updates')
  getUpdates(@Query() query: CheckUpdatesQueryDto) {
    return this.syncService.getAppUpdates(query);
  }

  @Get('admin/app-releases')
  @UseGuards(JwtAuthGuard, AdminGuard)
  getAdminAppReleases() {
    return this.syncService.getAdminAppReleases();
  }

  @Patch('admin/app-releases/:platform')
  @UseGuards(JwtAuthGuard, AdminGuard)
  updateAdminAppReleaseConfig(
    @Param('platform') platform: string,
    @Body() dto: UpdateAppReleaseConfigDto,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.syncService.updateAdminAppReleaseConfig(
      platform,
      dto,
      req.user.id,
    );
  }

  @Post('push')
  @UseGuards(JwtAuthGuard)
  @HttpCode(HttpStatus.OK)
  async push(
    @Req() req: AuthenticatedRequest,
    @Body() dto: SyncPushDto,
  ) {
    return this.syncService.push(req.user.id, dto);
  }

  @Get('status')
  @UseGuards(JwtAuthGuard)
  async status(
    @Req() req: AuthenticatedRequest,
    @Query() query: SyncPullDto,
  ) {
    return this.syncService.getStatus(req.user.id, query.since);
  }

  @Get('pull')
  @UseGuards(JwtAuthGuard)
  async pull(
    @Req() req: AuthenticatedRequest,
    @Query() query: SyncPullDto,
  ) {
    return this.syncService.pull(req.user.id, query.since);
  }

  @Get('realtime-auth')
  @UseGuards(JwtAuthGuard)
  async getRealtimeAuth(@Req() req: AuthenticatedRequest) {
    return this.syncService.createRealtimeAuth(req.user.id);
  }
}
