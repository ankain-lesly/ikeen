import { Test, TestingModule } from '@nestjs/testing';
import { JwtService } from '@nestjs/jwt';
import {
  BadRequestException,
  ConflictException,
  UnauthorizedException,
} from '@nestjs/common';
import { createHash } from 'node:crypto';
import bcrypt from 'bcryptjs';
import { AuthService } from './auth.service.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { EnvService } from '../../config/env.service.js';

type MockPrisma = {
  user: Record<string, ReturnType<typeof vi.fn>>;
  auth: Record<string, ReturnType<typeof vi.fn>>;
  verificationToken: Record<string, ReturnType<typeof vi.fn>>;
};

type MockJwt = {
  sign: ReturnType<typeof vi.fn>;
};

describe('AuthService', () => {
  let service: AuthService;
  let prisma: MockPrisma;
  let jwt: MockJwt;

  beforeEach(async () => {
    prisma = {
      user: {
        findUnique: vi.fn(),
        create: vi.fn(),
      },
      auth: {
        update: vi.fn(),
        create: vi.fn(),
      },
      verificationToken: {
        updateMany: vi.fn(),
        create: vi.fn(),
        findFirst: vi.fn(),
        update: vi.fn(),
      },
    };

    jwt = {
      sign: vi.fn().mockReturnValue('mock-jwt-token'),
    };

    const env = {
      RESEND_API_KEY: undefined,
      EMAIL_FROM: 'iKeen <noreply@ikeen.leslychuo.me>',
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AuthService,
        { provide: PrismaService, useValue: prisma },
        { provide: JwtService, useValue: jwt },
        { provide: EnvService, useValue: env },
      ],
    }).compile();

    service = module.get<AuthService>(AuthService);
  });

  describe('register', () => {
    it('should register a new user and return user + accessToken', async () => {
      prisma.user.findUnique.mockResolvedValue(null);

      const mockCreatedUser = {
        id: 'user-1',
        email: 'alex@example.com',
        username: 'alex_1234',
        firstName: 'Alex',
        lastName: 'Morgan',
        avatarUrl: null,
        createdAt: new Date(),
      };

      prisma.user.create.mockResolvedValue(mockCreatedUser);

      const result = await service.register({
        name: 'Alex Morgan',
        email: 'alex@example.com',
        password: 'password123',
      });

      expect(prisma.user.findUnique).toHaveBeenCalledWith({
        where: { email: 'alex@example.com' },
      });
      expect(prisma.user.create).toHaveBeenCalled();
      expect(jwt.sign).toHaveBeenCalledWith({
        sub: 'user-1',
        email: 'alex@example.com',
        username: 'alex_1234',
      });
      expect(result).toEqual({
        user: mockCreatedUser,
        accessToken: 'mock-jwt-token',
      });
    });

    it('should throw ConflictException if email already exists', async () => {
      prisma.user.findUnique.mockResolvedValue({ id: 'existing-id' });

      await expect(
        service.register({
          name: 'Alex Morgan',
          email: 'alex@example.com',
          password: 'password123',
        })
      ).rejects.toThrow(ConflictException);
    });
  });

  describe('login', () => {
    it('should authenticate user and return token when password matches', async () => {
      const hashedPassword = await bcrypt.hash('password123', 10);

      prisma.user.findUnique.mockResolvedValue({
        id: 'user-1',
        email: 'alex@example.com',
        username: 'alex_1234',
        firstName: 'Alex',
        lastName: 'Morgan',
        avatarUrl: null,
        createdAt: new Date(),
        auth: {
          password: hashedPassword,
        },
      });

      prisma.auth.update.mockResolvedValue({});

      const result = await service.login({
        email: 'alex@example.com',
        password: 'password123',
      });

      expect(result.accessToken).toBe('mock-jwt-token');
      expect(result.user.email).toBe('alex@example.com');
      expect(prisma.auth.update).toHaveBeenCalled();
    });

    it('should throw UnauthorizedException when user does not exist', async () => {
      prisma.user.findUnique.mockResolvedValue(null);

      await expect(
        service.login({
          email: 'wrong@example.com',
          password: 'password123',
        })
      ).rejects.toThrow(UnauthorizedException);
    });

    it('should throw UnauthorizedException when password is invalid', async () => {
      const hashedPassword = await bcrypt.hash('correct-password', 10);

      prisma.user.findUnique.mockResolvedValue({
        id: 'user-1',
        email: 'alex@example.com',
        auth: {
          password: hashedPassword,
        },
      });

      await expect(
        service.login({
          email: 'alex@example.com',
          password: 'wrong-password',
        })
      ).rejects.toThrow(UnauthorizedException);
    });
  });

  describe('getProfile', () => {
    it('should return user profile if user exists', async () => {
      const mockUser = {
        id: 'user-1',
        email: 'alex@example.com',
        username: 'alex_1234',
        firstName: 'Alex',
        lastName: 'Morgan',
        avatarUrl: null,
        status: 'active',
        createdAt: new Date(),
      };

      prisma.user.findUnique.mockResolvedValue(mockUser);

      const result = await service.getProfile('user-1');
      expect(result).toEqual(mockUser);
    });

    it('should throw UnauthorizedException if user is not found', async () => {
      prisma.user.findUnique.mockResolvedValue(null);

      await expect(service.getProfile('missing-id')).rejects.toThrow(
        UnauthorizedException,
      );
    });
  });

  describe('requestPasswordReset', () => {
    it('returns generic ok response without creating token when email is unknown', async () => {
      prisma.user.findUnique.mockResolvedValue(null);

      const res = await service.requestPasswordReset({
        email: 'unknown@example.com',
      });

      expect(res.ok).toBe(true);
      expect(prisma.verificationToken.create).not.toHaveBeenCalled();
    });

    it('cancels prior pending tokens and creates a new password_reset token for known user', async () => {
      prisma.user.findUnique.mockResolvedValue({
        id: 'user-1',
        email: 'alex@example.com',
        firstName: 'Alex',
      });
      prisma.verificationToken.updateMany.mockResolvedValue({ count: 1 });
      prisma.verificationToken.create.mockResolvedValue({ id: 'tok-1' });

      const res = await service.requestPasswordReset({
        email: 'Alex@Example.com',
      });

      expect(res.ok).toBe(true);
      expect(prisma.verificationToken.updateMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            identifier: 'alex@example.com',
            type: 'password_reset',
            status: 'pending',
          },
        }),
      );
      expect(prisma.verificationToken.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            userId: 'user-1',
            identifier: 'alex@example.com',
            type: 'password_reset',
            method: 'code',
            status: 'pending',
          }),
        }),
      );
    });
  });

  describe('resetPassword', () => {
    it('updates password and marks token verified when code matches', async () => {
      const code = '654321';
      const tokenHash = createHash('sha256')
        .update(`alex@example.com:${code}`)
        .digest('hex');

      prisma.verificationToken.findFirst.mockResolvedValue({
        id: 'tok-1',
        tokenHash,
        attempts: 0,
        expiresAt: new Date(Date.now() + 10 * 60 * 1000),
      });
      prisma.user.findUnique.mockResolvedValue({
        id: 'user-1',
        email: 'alex@example.com',
        auth: { id: 'auth-1' },
      });
      prisma.auth.update.mockResolvedValue({});
      prisma.verificationToken.update.mockResolvedValue({});

      const res = await service.resetPassword({
        email: 'alex@example.com',
        code,
        newPassword: 'newSecurePassword123',
      });

      expect(res.ok).toBe(true);
      expect(prisma.auth.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { userId: 'user-1' },
        }),
      );
      expect(prisma.verificationToken.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 'tok-1' },
          data: expect.objectContaining({ status: 'verified' }),
        }),
      );
    });

    it('increments attempts and throws BadRequestException on wrong code', async () => {
      const tokenHash = createHash('sha256')
        .update('alex@example.com:654321')
        .digest('hex');

      prisma.verificationToken.findFirst.mockResolvedValue({
        id: 'tok-1',
        tokenHash,
        attempts: 0,
        expiresAt: new Date(Date.now() + 10 * 60 * 1000),
      });
      prisma.verificationToken.update.mockResolvedValue({});

      await expect(
        service.resetPassword({
          email: 'alex@example.com',
          code: '000000',
          newPassword: 'newSecurePassword123',
        }),
      ).rejects.toThrow(BadRequestException);

      expect(prisma.verificationToken.update).toHaveBeenCalledWith({
        where: { id: 'tok-1' },
        data: { attempts: { increment: 1 } },
      });
    });

    it('marks expired and throws BadRequestException when token is expired', async () => {
      prisma.verificationToken.findFirst.mockResolvedValue({
        id: 'tok-1',
        tokenHash: 'abc',
        attempts: 0,
        expiresAt: new Date(Date.now() - 1000),
      });
      prisma.verificationToken.update.mockResolvedValue({});

      await expect(
        service.resetPassword({
          email: 'alex@example.com',
          code: '654321',
          newPassword: 'newSecurePassword123',
        }),
      ).rejects.toThrow(BadRequestException);

      expect(prisma.verificationToken.update).toHaveBeenCalledWith({
        where: { id: 'tok-1' },
        data: { status: 'expired' },
      });
    });
  });
});
