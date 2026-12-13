import { Injectable, NotFoundException } from '@nestjs/common';
import type {
  UserDetail,
  UserRole,
  UserStatus,
  UserSummary,
  UsersFilters,
  UsersListResponse,
} from '@repo/types/users';
import type { UserSettings, UserSettingsRecord } from '@repo/types';
import { Prisma } from '../../generated/prisma/client.js';
import { PrismaService } from '../../prisma/prisma.service.js';

const USER_SUMMARY_SELECT = {
  id: true,
  firstName: true,
  lastName: true,
  username: true,
  email: true,
  type: true,
  status: true,
  isEmailVerified: true,
  avatarUrl: true,
  lastLogin: true,
  createdAt: true,
  updatedAt: true,
  _count: {
    select: {
      notes: { where: { deletedAt: null } },
      folders: { where: { deletedAt: null } },
      reminders: { where: { deletedAt: null } },
      chatConversations: true,
      apiKeys: true,
      noteShares: true,
      pushTokens: true,
    },
  },
} satisfies Prisma.UserSelect;

type UserSummaryRow = Prisma.UserGetPayload<{ select: typeof USER_SUMMARY_SELECT }>;

function toUserSummary(row: UserSummaryRow): UserSummary {
  return {
    id: row.id,
    firstName: row.firstName,
    lastName: row.lastName,
    username: row.username,
    email: row.email,
    type: row.type as UserRole,
    status: row.status as UserStatus,
    isEmailVerified: row.isEmailVerified,
    avatarUrl: row.avatarUrl,
    lastLogin: row.lastLogin ? row.lastLogin.toISOString() : null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    counts: {
      notes: row._count.notes,
      folders: row._count.folders,
      reminders: row._count.reminders,
      chatConversations: row._count.chatConversations,
      apiKeys: row._count.apiKeys,
      noteShares: row._count.noteShares,
      pushTokens: row._count.pushTokens,
    },
  };
}

@Injectable()
export class UsersService {
  constructor(private readonly prisma: PrismaService) {}

  async listUsers(filters: UsersFilters = {}): Promise<UsersListResponse> {
    const page = filters.page && filters.page > 0 ? filters.page : 1;
    const limit =
      filters.limit && filters.limit > 0 ? Math.min(filters.limit, 100) : 20;
    const skip = (page - 1) * limit;

    const where: Prisma.UserWhereInput = {};
    if (filters.type) {
      where.type = filters.type;
    }
    if (filters.status) {
      where.status = filters.status;
    }
    const trimmedSearch = filters.search?.trim();
    if (trimmedSearch) {
      where.OR = [
        { email: { contains: trimmedSearch, mode: 'insensitive' } },
        { username: { contains: trimmedSearch, mode: 'insensitive' } },
        { firstName: { contains: trimmedSearch, mode: 'insensitive' } },
        { lastName: { contains: trimmedSearch, mode: 'insensitive' } },
      ];
    }

    const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);

    const [
      rows,
      total,
      totalUsers,
      activeUsers,
      newLast7Days,
      activeLast7Days,
      verifiedUsers,
      adminUsers,
    ] = await Promise.all([
      this.prisma.user.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
        select: USER_SUMMARY_SELECT,
      }),
      this.prisma.user.count({ where }),
      this.prisma.user.count(),
      this.prisma.user.count({ where: { status: 'active' } }),
      this.prisma.user.count({ where: { createdAt: { gte: sevenDaysAgo } } }),
      this.prisma.user.count({ where: { lastLogin: { gte: sevenDaysAgo } } }),
      this.prisma.user.count({ where: { isEmailVerified: true } }),
      this.prisma.user.count({ where: { type: 'admin' } }),
    ]);

    return {
      data: rows.map(toUserSummary),
      stats: {
        totalUsers,
        activeUsers,
        newLast7Days,
        activeLast7Days,
        verifiedUsers,
        adminUsers,
      },
      meta: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  async getUserDetail(id: string): Promise<UserDetail> {
    const row = await this.prisma.user.findUnique({
      where: { id },
      select: {
        ...USER_SUMMARY_SELECT,
        phone: true,
        isPhoneVerified: true,
        _count: {
          select: {
            ...USER_SUMMARY_SELECT._count.select,
            chatMemories: true,
            auditLogs: true,
          },
        },
        auditLogs: {
          orderBy: { createdAt: 'desc' },
          take: 10,
          select: {
            id: true,
            action: true,
            severity: true,
            resourceType: true,
            resourceId: true,
            details: true,
            createdAt: true,
          },
        },
      },
    });

    if (!row) {
      throw new NotFoundException(`User with id "${id}" not found.`);
    }

    return {
      ...toUserSummary(row),
      phone: row.phone,
      isPhoneVerified: row.isPhoneVerified,
      chatMemoriesCount: row._count.chatMemories,
      auditLogsCount: row._count.auditLogs,
      recentActivity: row.auditLogs.map((entry) => ({
        id: entry.id,
        action: entry.action,
        severity: entry.severity,
        resourceType: entry.resourceType,
        resourceId: entry.resourceId,
        details: entry.details,
        createdAt: entry.createdAt.toISOString(),
      })),
    };
  }

  async getUserSettings(userId: string): Promise<UserSettingsRecord> {
    const row = await this.prisma.userSettings.findUnique({
      where: { userId },
    });
    if (!row) {
      return {
        id: '',
        userId,
        background: null,
        createdAt: new Date(0).toISOString(),
        updatedAt: new Date(0).toISOString(),
      };
    }
    return {
      id: row.id,
      userId: row.userId,
      background: (row.background ?? null) as UserSettings['background'],
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    };
  }

  async upsertUserSettings(
    userId: string,
    patch: UserSettings,
    clientUpdatedAt?: string,
  ): Promise<UserSettingsRecord> {
    const existing = await this.prisma.userSettings.findUnique({
      where: { userId },
    });

    if (existing && clientUpdatedAt) {
      const parsed = new Date(clientUpdatedAt);
      if (!Number.isNaN(parsed.getTime()) && parsed <= existing.updatedAt) {
        return {
          id: existing.id,
          userId: existing.userId,
          background: (existing.background ?? null) as UserSettings['background'],
          createdAt: existing.createdAt.toISOString(),
          updatedAt: existing.updatedAt.toISOString(),
        };
      }
    }

    // Defensively strip any accidental localUri before persisting
    let sanitizedBg: Record<string, unknown> | null | undefined = undefined;
    if (patch.background !== undefined) {
      if (patch.background === null) {
        sanitizedBg = null;
      } else {
        const { localUri: _stripped, ...rest } = patch.background;
        sanitizedBg = rest as Record<string, unknown>;
      }
    }

    const bgValue =
      sanitizedBg === undefined
        ? undefined
        : sanitizedBg === null
          ? Prisma.JsonNull
          : (sanitizedBg as Prisma.InputJsonValue);

    const saved = existing
      ? await this.prisma.userSettings.update({
          where: { userId },
          data: {
            ...(bgValue !== undefined ? { background: bgValue } : {}),
          },
        })
      : await this.prisma.userSettings.create({
          data: {
            userId,
            ...(bgValue !== undefined ? { background: bgValue } : {}),
          },
        });

    return {
      id: saved.id,
      userId: saved.userId,
      background: (saved.background ?? null) as UserSettings['background'],
      createdAt: saved.createdAt.toISOString(),
      updatedAt: saved.updatedAt.toISOString(),
    };
  }
}
