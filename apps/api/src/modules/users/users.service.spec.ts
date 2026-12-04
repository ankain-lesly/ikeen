import { NotFoundException } from '@nestjs/common';
import { describe, expect, it, vi, beforeEach } from 'vitest';
import { UsersService } from './users.service.js';

describe('UsersService', () => {
  let service: UsersService;
  let mockPrisma: {
    user: {
      findMany: ReturnType<typeof vi.fn>;
      findUnique: ReturnType<typeof vi.fn>;
      count: ReturnType<typeof vi.fn>;
    };
  };

  const now = new Date('2026-12-04T08:00:00.000Z');

  beforeEach(() => {
    mockPrisma = {
      user: {
        findMany: vi.fn(),
        findUnique: vi.fn(),
        count: vi.fn(),
      },
    };
    service = new UsersService(mockPrisma as never);
  });

  it('lists users with search/role/status filters and returns brief stats', async () => {
    mockPrisma.user.findMany.mockResolvedValue([
      {
        id: 'user-1',
        firstName: 'Ada',
        lastName: 'Lovelace',
        username: 'ada',
        email: 'ada@ikeen.app',
        type: 'admin',
        status: 'active',
        isEmailVerified: true,
        avatarUrl: null,
        lastLogin: now,
        createdAt: now,
        updatedAt: now,
        _count: {
          notes: 12,
          folders: 3,
          reminders: 4,
          chatConversations: 2,
          apiKeys: 1,
          noteShares: 1,
          pushTokens: 2,
        },
      },
    ]);
    mockPrisma.user.count
      .mockResolvedValueOnce(1) // filtered total
      .mockResolvedValueOnce(50) // totalUsers
      .mockResolvedValueOnce(45) // activeUsers
      .mockResolvedValueOnce(8) // newLast7Days
      .mockResolvedValueOnce(20) // activeLast7Days
      .mockResolvedValueOnce(40) // verifiedUsers
      .mockResolvedValueOnce(2); // adminUsers

    const res = await service.listUsers({
      page: 1,
      limit: 20,
      search: 'ada',
      type: 'admin',
      status: 'active',
    });

    expect(mockPrisma.user.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          type: 'admin',
          status: 'active',
          OR: expect.arrayContaining([
            { email: { contains: 'ada', mode: 'insensitive' } },
            { username: { contains: 'ada', mode: 'insensitive' } },
          ]),
        }),
      }),
    );
    expect(res.data).toHaveLength(1);
    expect(res.data[0].counts).toEqual({
      notes: 12,
      folders: 3,
      reminders: 4,
      chatConversations: 2,
      apiKeys: 1,
      noteShares: 1,
      pushTokens: 2,
    });
    expect(res.stats).toEqual({
      totalUsers: 50,
      activeUsers: 45,
      newLast7Days: 8,
      activeLast7Days: 20,
      verifiedUsers: 40,
      adminUsers: 2,
    });
    expect(res.meta).toEqual({ total: 1, page: 1, limit: 20, totalPages: 1 });
  });

  it('returns detailed user profile with counts and recent activity', async () => {
    mockPrisma.user.findUnique.mockResolvedValue({
      id: 'user-1',
      firstName: 'Ada',
      lastName: 'Lovelace',
      username: 'ada',
      email: 'ada@ikeen.app',
      phone: null,
      isPhoneVerified: false,
      type: 'user',
      status: 'active',
      isEmailVerified: true,
      avatarUrl: null,
      lastLogin: now,
      createdAt: now,
      updatedAt: now,
      _count: {
        notes: 5,
        folders: 1,
        reminders: 2,
        chatConversations: 1,
        apiKeys: 0,
        noteShares: 0,
        pushTokens: 1,
        chatMemories: 3,
        auditLogs: 14,
      },
      auditLogs: [
        {
          id: 'log-1',
          action: 'sync.note.updated',
          severity: 'INFO',
          resourceType: 'note',
          resourceId: 'note-1',
          details: 'updated mutation applied to note.',
          createdAt: now,
        },
      ],
    });

    const detail = await service.getUserDetail('user-1');
    expect(detail.chatMemoriesCount).toBe(3);
    expect(detail.auditLogsCount).toBe(14);
    expect(detail.recentActivity).toHaveLength(1);
    expect(detail.recentActivity[0].action).toBe('sync.note.updated');
  });

  it('throws NotFoundException when user does not exist', async () => {
    mockPrisma.user.findUnique.mockResolvedValue(null);
    await expect(service.getUserDetail('missing')).rejects.toThrow(
      NotFoundException,
    );
  });
});
