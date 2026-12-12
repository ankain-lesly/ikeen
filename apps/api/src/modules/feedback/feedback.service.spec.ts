import { NotFoundException } from '@nestjs/common';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { FeedbackService } from './feedback.service.js';

describe('FeedbackService', () => {
  let service: FeedbackService;
  let mockPrisma: {
    feedback: {
      create: ReturnType<typeof vi.fn>;
      findMany: ReturnType<typeof vi.fn>;
      count: ReturnType<typeof vi.fn>;
      findUnique: ReturnType<typeof vi.fn>;
      update: ReturnType<typeof vi.fn>;
      delete: ReturnType<typeof vi.fn>;
    };
  };

  const now = new Date('2026-12-12T10:00:00.000Z');

  beforeEach(() => {
    mockPrisma = {
      feedback: {
        create: vi.fn(),
        findMany: vi.fn(),
        count: vi.fn(),
        findUnique: vi.fn(),
        update: vi.fn(),
        delete: vi.fn(),
      },
    };
    service = new FeedbackService(mockPrisma as never);
  });

  it('creates feedback for an authenticated user with userId set', async () => {
    const created = {
      id: 'fb-1',
      userId: 'user-1',
      rating: 5,
      category: 'feature',
      tags: ['sync', 'editor'],
      message: 'Love the new editor',
      contactEmail: null,
      platform: 'mobile',
      appVersion: '2.1.0',
      pagePath: '/settings',
      status: 'open',
      createdAt: now,
      updatedAt: now,
      user: {
        id: 'user-1',
        email: 'ada@ikeen.app',
        firstName: 'Ada',
        lastName: 'Lovelace',
        username: 'ada',
      },
    };
    mockPrisma.feedback.create.mockResolvedValue(created);

    const result = await service.create('user-1', {
      rating: 5,
      category: 'feature',
      tags: ['sync', 'editor'],
      message: '  Love the new editor  ',
      platform: 'mobile',
      appVersion: '2.1.0',
      pagePath: '/settings',
    });

    expect(mockPrisma.feedback.create).toHaveBeenCalledWith({
      data: {
        userId: 'user-1',
        rating: 5,
        category: 'feature',
        tags: ['sync', 'editor'],
        message: 'Love the new editor',
        contactEmail: null,
        platform: 'mobile',
        appVersion: '2.1.0',
        pagePath: '/settings',
      },
      include: {
        user: {
          select: {
            id: true,
            email: true,
            firstName: true,
            lastName: true,
            username: true,
          },
        },
      },
    });
    expect(result).toEqual(created);
  });

  it('creates anonymous feedback with userId null and defaults', async () => {
    const created = {
      id: 'fb-2',
      userId: null,
      rating: 3,
      category: 'other',
      tags: [],
      message: null,
      contactEmail: 'anon@example.com',
      platform: 'web',
      appVersion: null,
      pagePath: null,
      status: 'open',
      createdAt: now,
      updatedAt: now,
      user: null,
    };
    mockPrisma.feedback.create.mockResolvedValue(created);

    const result = await service.create(null, {
      rating: 3,
      contactEmail: 'anon@example.com',
    });

    expect(mockPrisma.feedback.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: {
          userId: null,
          rating: 3,
          category: 'other',
          tags: [],
          message: null,
          contactEmail: 'anon@example.com',
          platform: 'web',
          appVersion: null,
          pagePath: null,
        },
      }),
    );
    expect(result.userId).toBeNull();
  });

  it('lists feedback for admin with filters, search, and pagination', async () => {
    const items = [
      {
        id: 'fb-1',
        userId: 'user-1',
        rating: 2,
        category: 'bug',
        tags: ['crash'],
        message: 'App crashed on save',
        contactEmail: null,
        platform: 'web',
        appVersion: '1.0.0',
        pagePath: '/notes',
        status: 'open',
        createdAt: now,
        updatedAt: now,
        user: {
          id: 'user-1',
          email: 'ada@ikeen.app',
          firstName: 'Ada',
          lastName: 'Lovelace',
          username: 'ada',
        },
      },
    ];
    mockPrisma.feedback.findMany.mockResolvedValue(items);
    mockPrisma.feedback.count.mockResolvedValue(1);

    const result = await service.findAllAdmin({
      status: 'open',
      category: 'bug',
      platform: 'web',
      rating: 2,
      search: 'crash',
      limit: 20,
      offset: 10,
    });

    expect(mockPrisma.feedback.findMany).toHaveBeenCalledWith({
      where: {
        status: 'open',
        category: 'bug',
        platform: 'web',
        rating: 2,
        OR: [
          { message: { contains: 'crash', mode: 'insensitive' } },
          { contactEmail: { contains: 'crash', mode: 'insensitive' } },
          { category: { contains: 'crash', mode: 'insensitive' } },
          { pagePath: { contains: 'crash', mode: 'insensitive' } },
          {
            user: {
              OR: [
                { email: { contains: 'crash', mode: 'insensitive' } },
                { firstName: { contains: 'crash', mode: 'insensitive' } },
                { lastName: { contains: 'crash', mode: 'insensitive' } },
                { username: { contains: 'crash', mode: 'insensitive' } },
              ],
            },
          },
        ],
      },
      orderBy: { createdAt: 'desc' },
      take: 20,
      skip: 10,
      include: {
        user: {
          select: {
            id: true,
            email: true,
            firstName: true,
            lastName: true,
            username: true,
          },
        },
      },
    });
    expect(mockPrisma.feedback.count).toHaveBeenCalledWith({
      where: expect.objectContaining({
        status: 'open',
        category: 'bug',
        platform: 'web',
        rating: 2,
      }),
    });
    expect(result).toEqual({ items, total: 1 });
  });

  it('updates feedback status when record exists', async () => {
    const existing = { id: 'fb-1', status: 'open' };
    const updated = { id: 'fb-1', status: 'resolved', user: null };
    mockPrisma.feedback.findUnique.mockResolvedValue(existing);
    mockPrisma.feedback.update.mockResolvedValue(updated);

    const result = await service.updateStatus('fb-1', 'resolved');

    expect(mockPrisma.feedback.update).toHaveBeenCalledWith({
      where: { id: 'fb-1' },
      data: { status: 'resolved' },
      include: {
        user: {
          select: {
            id: true,
            email: true,
            firstName: true,
            lastName: true,
            username: true,
          },
        },
      },
    });
    expect(result).toEqual(updated);
  });

  it('throws NotFoundException when updating status of missing feedback', async () => {
    mockPrisma.feedback.findUnique.mockResolvedValue(null);

    await expect(service.updateStatus('missing', 'resolved')).rejects.toThrow(
      NotFoundException,
    );
    expect(mockPrisma.feedback.update).not.toHaveBeenCalled();
  });

  it('deletes feedback when record exists', async () => {
    mockPrisma.feedback.findUnique.mockResolvedValue({ id: 'fb-1' });
    mockPrisma.feedback.delete.mockResolvedValue({ id: 'fb-1' });

    const result = await service.remove('fb-1');

    expect(mockPrisma.feedback.delete).toHaveBeenCalledWith({
      where: { id: 'fb-1' },
    });
    expect(result).toEqual({ deleted: true, id: 'fb-1' });
  });

  it('throws NotFoundException when deleting missing feedback', async () => {
    mockPrisma.feedback.findUnique.mockResolvedValue(null);

    await expect(service.remove('missing')).rejects.toThrow(NotFoundException);
    expect(mockPrisma.feedback.delete).not.toHaveBeenCalled();
  });
});
