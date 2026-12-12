import { Injectable, NotFoundException } from '@nestjs/common';
import type { FeedbackStatus } from '@repo/types/feedback';
import type { Prisma } from '../../generated/prisma/client.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import type { CreateFeedbackDto } from './dto/create-feedback.dto.js';
import type { ListFeedbackQueryDto } from './dto/list-feedback-query.dto.js';

const USER_SUMMARY_SELECT = {
  id: true,
  email: true,
  firstName: true,
  lastName: true,
  username: true,
} as const;

@Injectable()
export class FeedbackService {
  constructor(private readonly prisma: PrismaService) {}

  async create(userId: string | null, dto: CreateFeedbackDto) {
    return this.prisma.feedback.create({
      data: {
        userId,
        rating: dto.rating,
        category: dto.category?.trim() || 'other',
        tags: dto.tags ?? [],
        message: dto.message?.trim() || null,
        contactEmail: dto.contactEmail?.trim() || null,
        platform: dto.platform ?? 'web',
        appVersion: dto.appVersion?.trim() || null,
        pagePath: dto.pagePath?.trim() || null,
      },
      include: {
        user: { select: USER_SUMMARY_SELECT },
      },
    });
  }

  async findAllAdmin(query: ListFeedbackQueryDto) {
    const where: Prisma.FeedbackWhereInput = {};

    if (query.status) {
      where.status = query.status;
    }
    if (query.category?.trim()) {
      where.category = query.category.trim();
    }
    if (query.platform) {
      where.platform = query.platform;
    }
    if (query.rating !== undefined) {
      where.rating = query.rating;
    }

    const search = query.search?.trim();
    if (search) {
      where.OR = [
        { message: { contains: search, mode: 'insensitive' } },
        { contactEmail: { contains: search, mode: 'insensitive' } },
        { category: { contains: search, mode: 'insensitive' } },
        { pagePath: { contains: search, mode: 'insensitive' } },
        {
          user: {
            OR: [
              { email: { contains: search, mode: 'insensitive' } },
              { firstName: { contains: search, mode: 'insensitive' } },
              { lastName: { contains: search, mode: 'insensitive' } },
              { username: { contains: search, mode: 'insensitive' } },
            ],
          },
        },
      ];
    }

    const limit = query.limit ?? 50;
    const offset = query.offset ?? 0;

    const [items, total] = await Promise.all([
      this.prisma.feedback.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        take: limit,
        skip: offset,
        include: {
          user: { select: USER_SUMMARY_SELECT },
        },
      }),
      this.prisma.feedback.count({ where }),
    ]);

    return { items, total };
  }

  async updateStatus(id: string, status: FeedbackStatus) {
    const existing = await this.prisma.feedback.findUnique({ where: { id } });
    if (!existing) {
      throw new NotFoundException('Feedback not found');
    }

    return this.prisma.feedback.update({
      where: { id },
      data: { status },
      include: {
        user: { select: USER_SUMMARY_SELECT },
      },
    });
  }

  async remove(id: string) {
    const existing = await this.prisma.feedback.findUnique({ where: { id } });
    if (!existing) {
      throw new NotFoundException('Feedback not found');
    }

    await this.prisma.feedback.delete({ where: { id } });
    return { deleted: true, id };
  }
}
