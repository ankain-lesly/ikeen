import {
  Controller,
  Delete,
  Get,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import type { Request } from 'express';
import type { AuditSeverity, AuditSource } from '@repo/types/audit';
import { AuditService } from './audit.service.js';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { AdminGuard } from '../auth/guards/admin.guard.js';

@Controller(['audit-logs', 'api/v1/audit-logs'])
@UseGuards(JwtAuthGuard, AdminGuard)
export class AuditController {
  constructor(private readonly auditService: AuditService) {}

  @Get()
  async getLogs(
    @Query('page') page?: string,
    @Query('limit') limit?: string,
    @Query('action') action?: string,
    @Query('severity') severity?: AuditSeverity,
    @Query('resourceType') resourceType?: string,
    @Query('resourceId') resourceId?: string,
    @Query('includeBlocks') includeBlocks?: string,
    @Query('source') source?: AuditSource,
    @Query('userId') userId?: string,
    @Query('search') search?: string,
    @Query('from') from?: string,
    @Query('to') to?: string,
  ) {
    return this.auditService.getLogs({
      page: page ? parseInt(page, 10) : undefined,
      limit: limit ? parseInt(limit, 10) : undefined,
      action,
      severity,
      resourceType,
      resourceId,
      includeBlocks: includeBlocks === 'true',
      source,
      userId,
      search,
      from,
      to,
    });
  }

  @Delete('prune')
  async pruneLogs(
    @Req() req: Request & { user: { id: string } },
    @Query('olderThanDays') olderThanDays?: string,
  ) {
    const parsed = olderThanDays ? parseInt(olderThanDays, 10) : undefined;
    return this.auditService.pruneLogs({
      olderThanDays: parsed !== undefined && !Number.isNaN(parsed) ? parsed : undefined,
      actorUserId: req.user.id,
      req,
    });
  }
}
