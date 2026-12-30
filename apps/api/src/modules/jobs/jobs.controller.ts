import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { IsString } from 'class-validator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import type { AuthenticatedRequest } from '../auth/jwt.strategy.js';
import { JobsService } from './jobs.service.js';
import { QStashSignatureGuard } from './qstash-signature.guard.js';

class ExecuteScheduledJobDto {
  @IsString()
  jobId!: string;
}

@Controller('jobs/scheduled')
export class JobsController {
  constructor(private readonly jobsService: JobsService) {}

  @Get()
  @UseGuards(JwtAuthGuard)
  async list(@Req() req: AuthenticatedRequest) {
    const jobs = await this.jobsService.listForUser(req.user.id);
    return { jobs };
  }

  /**
   * Manual dev/testing trigger for a scheduled task.
   */
  @Post(':id/run-now')
  @UseGuards(JwtAuthGuard)
  @HttpCode(HttpStatus.OK)
  async runNow(@Req() req: AuthenticatedRequest, @Param('id') id: string) {
    return this.jobsService.runNow(req.user.id, id);
  }

  /**
   * Signed QStash webhook invoked when a scheduled task fires.
   * URL: POST /api/v1/jobs/scheduled/execute
   */
  @Post('execute')
  @UseGuards(QStashSignatureGuard)
  @HttpCode(HttpStatus.OK)
  async execute(@Body() dto: ExecuteScheduledJobDto) {
    return this.jobsService.executeJob(dto.jobId);
  }
}
