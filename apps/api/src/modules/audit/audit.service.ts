import { Injectable, Logger } from '@nestjs/common';
import type { Request } from 'express';
import { PrismaService } from '../../prisma/prisma.service.js';
import type {
  AgentAuditParams,
  AuditChange,
  AuditLogParams,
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
   * Agent mutations: system-originated, conversation-scoped, fire-and-forget.
   */
  logAgent(params: AgentAuditParams): void {
    void this.log({
      userId: params.userId,
      action: params.action,
      details: params.details,
      severity: params.severity ?? 'INFO',
      resourceType: params.resourceType,
      resourceId: params.resourceId,
      isSystem: true,
      success: params.success ?? true,
      errorMessage: params.errorMessage,
      changes: params.changes,
      metadata: {
        source: 'ikeen-agent',
        conversationId: params.conversationId,
        ...params.metadata,
      },
    });
  }
  isEqual(a: unknown, b: unknown): boolean {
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

  trackChanges<T extends Record<string, unknown>>(
    oldData: Partial<T>,
    newData: Partial<T>,
    fields: (keyof T)[],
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

        if (!this.isEqual(oldVal, newVal)) {
          changes[field as string] = {
            old: oldVal,
            new: newVal,
          };
        }
      }
    }

    return changes;
  }

  async getLogs(params: {
    page?: number;
    limit?: number;
    action?: string;
    severity?: string;
    resourceType?: string;
    userId?: string;
    search?: string;
  }) {
    const page = params.page && params.page > 0 ? params.page : 1;
    const limit =
      params.limit && params.limit > 0 ? Math.min(params.limit, 100) : 50;
    const skip = (page - 1) * limit;

    const where: any = {};
    if (params.action) {
      where.action = { contains: params.action, mode: 'insensitive' };
    }
    if (params.severity) {
      where.severity = params.severity;
    }
    if (params.resourceType) {
      where.resourceType = params.resourceType;
    }
    if (params.userId) {
      where.userId = params.userId;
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
