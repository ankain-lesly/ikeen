import { Injectable, Logger } from '@nestjs/common';
import type { Request } from 'express';
import type { AuditPruneResponse, AuditSource } from '@repo/types/audit';
import type { Prisma } from '../../generated/prisma/client.js';
import { stripUndefined } from '../../common/utils/object.util.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import type {
  AuditChange,
  AuditLogParams,
  AuditSeverity,
  EntityAuditEventPayload,
  EntityAuditMutationPayload,
} from './audit.types.js';

@Injectable()
export class AuditService {
  private readonly logger = new Logger(AuditService.name);

  constructor(private readonly prisma: PrismaService) {}

  async log(params: AuditLogParams): Promise<void> {
    try {
      const { ipAddress, userAgent, requestPath, requestMethod } =
        extractRequestContext(params.req);

      await this.prisma.auditLog.create({
        data: {
          userId: params.userId,
          action: params.action,
          severity: params.severity || 'INFO',
          resourceType: params.resourceType,
          resourceId: params.resourceId,
          details: params.details,
          metadata: (params.metadata ?? undefined) as never,
          changes: (params.changes ?? undefined) as never,
          success: params.success ?? true,
          errorMessage: params.errorMessage,
          ipAddress,
          userAgent,
          requestPath,
          requestMethod,
          isSystem: params.isSystem ?? false,
        },
      });
    } catch (error) {
      this.logger.error('[Audit Log Error]', error);
    }
  }

  async logSuccess(params: Omit<AuditLogParams, 'success'>): Promise<void> {
    await this.log({ ...params, success: true });
  }

  async logFailure(
    params: Omit<AuditLogParams, 'success' | 'severity'>,
    error: Error,
  ): Promise<void> {
    await this.log({
      ...params,
      success: false,
      severity: 'ERROR',
      errorMessage: error.message,
    });
  }

  /**
   * Checks if a value is empty.
   * @param value - The value to check if it is empty.	
   * @returns True if the value is empty, false otherwise.	
   */
  private isEmpty(value: unknown): boolean {
    if (value === null || value === undefined) return true;
    if (typeof value === 'string') return value.trim().length === 0;
    if (Array.isArray(value)) return value.length === 0;
    if (typeof value === 'object' && !(value instanceof Date)) {
      return Object.keys(value).length === 0;
    }
    return false;
  }

  /**
   * Checks if two values are equal.
   * @param a - The first value to compare.
   * @param b - The second value to compare.
   * @returns True if the values are equal, false otherwise.
   */
  private isEqual(a: unknown, b: unknown): boolean {
    if (a === b) return true;
    if (a === null || b === null || a === undefined || b === undefined)
      return a === b;

    // Date vs ISO string comparison
    if (a instanceof Date || b instanceof Date) {
      const timeA =
        a instanceof Date ? a.getTime() : new Date(String(a)).getTime();
      const timeB =
        b instanceof Date ? b.getTime() : new Date(String(b)).getTime();
      return timeA === timeB;
    }

    // Array comparison
    if (Array.isArray(a) && Array.isArray(b)) {
      return (
        a.length === b.length &&
        a.every((val, idx) => this.isEqual(val, b[idx]))
      );
    }

    // Object comparison
    if (typeof a === 'object' && typeof b === 'object') {
      return JSON.stringify(a) === JSON.stringify(b);
    }

    return false;
  }

  /**
   * Tracks changes between two objects.
   * @param oldData - The old data to compare.
   * @param newData - The new data to compare.
   * @param fields - The fields to compare.
   * @returns The changes between the two objects.
   */
  trackChanges<T extends Record<string, unknown>>(
    oldData: Partial<T>,
    newData: Partial<T>,
    fields: readonly (keyof T)[],
  ): Record<string, AuditChange> {
    const changes: Record<string, AuditChange> = {};

    for (const field of fields) {
      // Only diff fields explicitly passed in the new payload
      if (
        Object.prototype.hasOwnProperty.call(newData, field) &&
        newData[field] !== undefined
      ) {
        const oldVal = oldData[field] ?? null;
        const newVal = newData[field] ?? null;

        if (this.isEmpty(oldVal) && this.isEmpty(newVal)) continue;

        if (!this.isEqual(oldVal, newVal)) {
          changes[field as string] = {
            old: oldVal instanceof Date ? oldVal.toISOString() : oldVal,
            new: newVal instanceof Date ? newVal.toISOString() : newVal,
          };
        }
      }
    }

    return changes;
  }

  /**
   * Logs a lightweight entity lifecycle event (e.g. creation) without diffing an empty oldState.
   */
  async logEntityEvent(params: EntityAuditEventPayload): Promise<void> {
    const actionLabel = params.action?.split('.').pop() ?? params.action;
    const defaultDetails = `${actionLabel} event applied to ${params.resourceType}.`;
    await this.persistEntityAudit(params, defaultDetails, undefined);
  }

  /**
   * Unified entity mutation logger across Web REST, Sync, Agent, and MCP.
   * Infers `T` from `oldState` so `newState` and `fields` are strictly type-checked.
   */
  async logEntityMutation<T extends Record<string, unknown>>(
    params: EntityAuditMutationPayload<T>,
  ): Promise<void> {
    const { oldState, newState, fields, resourceType, action, metadata } =
      params;

    const changes = this.trackChanges<T>(oldState, newState, fields);
    if (Object.keys(changes).length === 0) {
      return;
    }

    const actionLabel = action?.split('.').pop() ?? action;
    const oldVersion = oldState?.version;
    const newVersion = newState?.version ?? metadata?.version;
    const defaultDetails = [
      `${actionLabel} mutation applied to ${resourceType}.`,
      oldVersion !== undefined && newVersion !== undefined
        ? ` Version ${String(oldVersion)} -> ${String(newVersion)}`
        : '',
    ].join('');

    await this.persistEntityAudit(params, defaultDetails, changes);
  }

  private async persistEntityAudit(
    params: EntityAuditEventPayload,
    defaultDetails: string,
    changes: Record<string, AuditChange> | undefined,
  ): Promise<void> {
    const { ctx, metadata } = params;

    await this.log({
      userId: params.userId,
      action: params.action,
      severity: params.severity ?? ctx.severity ?? 'INFO',
      resourceType: params.resourceType,
      resourceId: params.resourceId,
      details: params.details ?? ctx.details ?? defaultDetails,
      changes,
      metadata: stripUndefined({
        source: ctx.source,
        deviceId: ctx.deviceId,
        mutationId: ctx.mutationId,
        conversationId: ctx.conversationId,
        clientId: ctx.clientId,
        apiKey: ctx.apiKey,
        ...metadata,
      }),
      isSystem: ctx.isSystem ?? ctx.source !== 'web',
      req: ctx.req,
    });
  }

  async getLogs(params: {
    page?: number;
    limit?: number;
    action?: string;
    severity?: AuditSeverity;
    resourceType?: string;
    resourceId?: string;
    includeBlocks?: boolean;
    source?: AuditSource;
    userId?: string;
    search?: string;
    from?: string;
    to?: string;
  }) {
    const page = params.page && params.page > 0 ? params.page : 1;
    const limit =
      params.limit && params.limit > 0 ? Math.min(params.limit, 100) : 50;
    const skip = (page - 1) * limit;

    const where: Prisma.AuditLogWhereInput = {};
    if (params.action) {
      where.action = { contains: params.action, mode: 'insensitive' };
    }
    if (params.severity) {
      where.severity = params.severity;
    }
    if (
      params.includeBlocks &&
      params.resourceType === 'note' &&
      params.resourceId
    ) {
      where.AND = [
        {
          OR: [
            { resourceType: 'note', resourceId: params.resourceId },
            {
              resourceType: 'note_block',
              metadata: { path: ['noteId'], equals: params.resourceId },
            },
          ],
        },
      ];
    } else {
      if (params.resourceType) {
        where.resourceType = params.resourceType;
      }
      if (params.resourceId) {
        where.resourceId = params.resourceId;
      }
    }
    if (params.source) {
      where.metadata = { path: ['source'], equals: params.source };
    }
    if (params.userId) {
      where.userId = params.userId;
    }

    const fromDate = params.from ? new Date(params.from) : undefined;
    const toDate = params.to ? new Date(params.to) : undefined;
    const validFrom =
      fromDate && !Number.isNaN(fromDate.getTime()) ? fromDate : undefined;
    const validTo =
      toDate && !Number.isNaN(toDate.getTime()) ? toDate : undefined;
    if (validFrom || validTo) {
      where.createdAt = stripUndefined({
        gte: validFrom,
        lte: validTo,
      });
    }

    if (params.search) {
      where.OR = [
        { action: { contains: params.search, mode: 'insensitive' } },
        { details: { contains: params.search, mode: 'insensitive' } },
        { resourceId: { contains: params.search, mode: 'insensitive' } },
        { resourceType: { contains: params.search, mode: 'insensitive' } },
      ];
    }

    const [logs, total] = await Promise.all([
      this.prisma.auditLog.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
        include: {
          user: {
            select: {
              id: true,
              username: true,
              email: true,
              firstName: true,
              lastName: true,
            },
          },
        },
      }),
      this.prisma.auditLog.count({ where }),
    ]);

    return {
      data: logs,
      meta: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  /**
   * Manually prunes audit logs older than `olderThanDays` (minimum 7 days, default 90).
   */
  async pruneLogs(params: {
    olderThanDays?: number;
    actorUserId: string;
    req?: Request;
  }): Promise<AuditPruneResponse> {
    const olderThanDays = Math.max(7, Math.floor(params.olderThanDays ?? 90));
    const cutoff = new Date(
      Date.now() - olderThanDays * 24 * 60 * 60 * 1000,
    );

    const { count: deletedCount } = await this.prisma.auditLog.deleteMany({
      where: { createdAt: { lt: cutoff } },
    });

    await this.logEntityEvent({
      userId: params.actorUserId,
      ctx: {
        source: 'web',
        isSystem: true,
        severity: 'WARN',
        details: `Pruned ${deletedCount} audit log(s) older than ${olderThanDays} days`,
        req: params.req,
      },
      action: 'web.audit_log.pruned',
      resourceType: 'audit_log',
      resourceId: 'retention',
      metadata: {
        olderThanDays,
        cutoff: cutoff.toISOString(),
        deletedCount,
      },
    });

    return {
      deletedCount,
      cutoff: cutoff.toISOString(),
      olderThanDays,
    };
  }
}

function extractRequestContext(req?: Request): {
  ipAddress?: string;
  userAgent?: string;
  requestPath?: string;
  requestMethod?: string;
} {
  if (!req) {
    return {};
  }

  const forwarded = req.headers?.['x-forwarded-for'];
  const realIp = req.headers?.['x-real-ip'];
  const rawIp = forwarded || realIp || req.ip;
  const ipAddress =
    typeof rawIp === 'string'
      ? rawIp
      : Array.isArray(rawIp)
        ? rawIp[0]
        : undefined;
  const userAgentHeader = req.headers?.['user-agent'];

  return {
    ipAddress,
    userAgent: Array.isArray(userAgentHeader)
      ? userAgentHeader[0]
      : userAgentHeader,
    requestPath: req.path || req.url,
    requestMethod: req.method,
  };
}
