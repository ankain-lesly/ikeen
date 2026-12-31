import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Query,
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

  @Get('runs')
  @UseGuards(JwtAuthGuard)
  async listRuns(
    @Req() req: AuthenticatedRequest,
    @Query('jobId') jobId?: string,
    @Query('status') status?: string,
    @Query('q') q?: string,
    @Query('limit') limit?: string,
    @Query('offset') offset?: string,
  ) {
    const parsedLimit = limit ? Number.parseInt(limit, 10) : undefined;
    const parsedOffset = offset ? Number.parseInt(offset, 10) : undefined;
    const normalizedStatus =
      status === 'unread' || status === 'failed' ? status : undefined;
    return this.jobsService.listRunsForUser(req.user.id, {
      jobId: jobId?.trim() || undefined,
      status: normalizedStatus,
      q: q?.trim() || undefined,
      limit: Number.isFinite(parsedLimit) ? parsedLimit : undefined,
      offset: Number.isFinite(parsedOffset) ? parsedOffset : undefined,
    });
  }

  @Post('runs/read-all')
  @UseGuards(JwtAuthGuard)
  @HttpCode(HttpStatus.OK)
  async markAllRunsRead(@Req() req: AuthenticatedRequest) {
    return this.jobsService.markAllRunsRead(req.user.id);
  }

  @Get('runs/:runId')
  @UseGuards(JwtAuthGuard)
  async getRun(@Req() req: AuthenticatedRequest, @Param('runId') runId: string) {
    return this.jobsService.getRunById(req.user.id, runId);
  }

  @Post('runs/:runId/read')
  @UseGuards(JwtAuthGuard)
  @HttpCode(HttpStatus.OK)
  async markRunRead(
    @Req() req: AuthenticatedRequest,
    @Param('runId') runId: string,
  ) {
    return this.jobsService.markRunRead(req.user.id, runId);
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

  /**
   * Signed QStash weekly maintenance webhook (e.g. 0 3 * * 0 UTC)
   * to prune scheduled_job_runs beyond the retention cap per job.
   * URL: POST /api/v1/jobs/scheduled/prune
   */
  @Post('prune')
  @UseGuards(QStashSignatureGuard)
  @HttpCode(HttpStatus.OK)
  async prune() {
    return this.jobsService.pruneAllOldRuns();
  }
}
