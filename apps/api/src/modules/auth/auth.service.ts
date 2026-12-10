import {
  BadRequestException,
  ConflictException,
  Injectable,
  InternalServerErrorException,
  Logger,
  UnauthorizedException,
} from '@nestjs/common';
import { createHash, randomInt, timingSafeEqual } from 'node:crypto';
import { JwtService } from '@nestjs/jwt';
import bcrypt from 'bcryptjs';
import { PrismaService } from '../../prisma/prisma.service.js';
import { EnvService } from '../../config/env.service.js';
import { RegisterDto } from './dto/register.dto.js';
import { LoginDto } from './dto/login.dto.js';
import { ForgotPasswordDto } from './dto/forgot-password.dto.js';
import { ResetPasswordDto } from './dto/reset-password.dto.js';

const PASSWORD_RESET_TTL_MS = 15 * 60 * 1000;
const PASSWORD_RESET_MAX_ATTEMPTS = 5;

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
    private readonly env: EnvService,
  ) {}

  async register(dto: RegisterDto) {
    const normalizedEmail = dto.email.trim().toLowerCase();

    const existingUser = await this.prisma.user.findUnique({
      where: { email: normalizedEmail },
    });

    if (existingUser) {
      throw new ConflictException('An account with this email already exists');
    }

    const emailPrefix = normalizedEmail
      .split('@')[0]
      .replace(/[^a-zA-Z0-9_]/g, '');
    const randomSuffix = Math.floor(1000 + Math.random() * 9000);
    const generatedUsername = `${emailPrefix || 'user'}_${randomSuffix}`;

    const hashedPassword = await bcrypt.hash(dto.password, 10);

    const nameParts = dto.name.trim().split(/\s+/);
    const firstName = nameParts[0] || 'User';
    const lastName = nameParts.slice(1).join(' ') || '';

    try {
      const user = await this.prisma.user.create({
        data: {
          email: normalizedEmail,
          username: generatedUsername,
          firstName,
          lastName,
          auth: {
            create: {
              type: 'password',
              provider: 'self',
              password: hashedPassword,
            },
          },
        },
        select: {
          id: true,
          email: true,
          username: true,
          firstName: true,
          lastName: true,
          avatarUrl: true,
          createdAt: true,
          type: true,
        },
      });

      const accessToken = this.generateToken(
        user.id,
        user.email,
        user.username,
      );

      this.logger.log(
        `[Auth:Register:Success] userId=${user.id} email=${user.email} username=${user.username}`,
      );

      return {
        user,
        accessToken,
      };
    } catch {
      throw new InternalServerErrorException('Failed to create account');
    }
  }

  async login(dto: LoginDto) {
    const normalizedEmail = dto.email.trim().toLowerCase();

    const user = await this.prisma.user.findUnique({
      where: { email: normalizedEmail },
      include: {
        auth: true,
      },
    });

    if (!user || !user.auth?.password) {
      throw new UnauthorizedException('Invalid email or password');
    }

    const isPasswordValid = await bcrypt.compare(
      dto.password,
      user.auth.password,
    );
    if (!isPasswordValid) {
      throw new UnauthorizedException('Invalid email or password');
    }

    await this.prisma.auth.update({
      where: { userId: user.id },
      data: { lastLogin: new Date() },
    });

    const accessToken = this.generateToken(user.id, user.email, user.username);

    this.logger.log(
      `[Auth:Login:Success] userId=${user.id} email=${user.email}`,
    );

    return {
      user: {
        id: user.id,
        email: user.email,
        username: user.username,
        firstName: user.firstName,
        lastName: user.lastName,
        avatarUrl: user.avatarUrl,
        createdAt: user.createdAt,
        type: user.type,
      },
      accessToken,
    };
  }

  async getProfile(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        email: true,
        username: true,
        firstName: true,
        lastName: true,
        avatarUrl: true,
        status: true,
        createdAt: true,
        type: true,
      },
    });

    if (!user) {
      throw new UnauthorizedException('User not found');
    }

    return user;
  }

  async requestPasswordReset(dto: ForgotPasswordDto) {
    const normalizedEmail = dto.email.trim().toLowerCase();
    const genericResponse = {
      ok: true,
      message:
        'If an account exists for this email, a 6-digit reset code has been sent.',
    };

    const user = await this.prisma.user.findUnique({
      where: { email: normalizedEmail },
      select: { id: true, email: true, firstName: true },
    });

    if (!user) {
      return genericResponse;
    }

    const now = new Date();
    const code = String(randomInt(100000, 1000000));
    const tokenHash = this.hashResetCode(normalizedEmail, code);

    // Cancel any existing pending password reset codes for this email
    await this.prisma.verificationToken.updateMany({
      where: {
        identifier: normalizedEmail,
        type: 'password_reset',
        status: 'pending',
      },
      data: {
        status: 'cancelled',
        cancelledAt: now,
      },
    });

    await this.prisma.verificationToken.create({
      data: {
        userId: user.id,
        identifier: normalizedEmail,
        identifierType: 'email',
        type: 'password_reset',
        method: 'code',
        status: 'pending',
        tokenHash,
        expiresAt: new Date(now.getTime() + PASSWORD_RESET_TTL_MS),
        lastSentAt: now,
      },
    });

    await this.sendPasswordResetEmail(user.email, code, user.firstName);

    return genericResponse;
  }

  async resetPassword(dto: ResetPasswordDto) {
    const normalizedEmail = dto.email.trim().toLowerCase();
    const code = dto.code.trim();
    const now = new Date();

    const tokenRecord = await this.prisma.verificationToken.findFirst({
      where: {
        identifier: normalizedEmail,
        type: 'password_reset',
        status: 'pending',
      },
      orderBy: { createdAt: 'desc' },
    });

    if (!tokenRecord) {
      throw new BadRequestException('Invalid or expired reset code');
    }

    if (tokenRecord.expiresAt.getTime() <= now.getTime()) {
      await this.prisma.verificationToken.update({
        where: { id: tokenRecord.id },
        data: { status: 'expired' },
      });
      throw new BadRequestException('Reset code has expired. Please request a new one.');
    }

    if (tokenRecord.attempts >= PASSWORD_RESET_MAX_ATTEMPTS) {
      await this.prisma.verificationToken.update({
        where: { id: tokenRecord.id },
        data: { status: 'cancelled', cancelledAt: now },
      });
      throw new BadRequestException('Too many failed attempts. Please request a new code.');
    }

    const expectedHash = this.hashResetCode(normalizedEmail, code);
    const storedBuf = Buffer.from(tokenRecord.tokenHash, 'hex');
    const providedBuf = Buffer.from(expectedHash, 'hex');
    const isMatch =
      storedBuf.length === providedBuf.length &&
      timingSafeEqual(storedBuf, providedBuf);

    if (!isMatch) {
      await this.prisma.verificationToken.update({
        where: { id: tokenRecord.id },
        data: { attempts: { increment: 1 } },
      });
      throw new BadRequestException('Invalid reset code');
    }

    const user = await this.prisma.user.findUnique({
      where: { email: normalizedEmail },
      include: { auth: true },
    });

    if (!user) {
      throw new BadRequestException('Account not found');
    }

    const hashedPassword = await bcrypt.hash(dto.newPassword, 10);

    if (user.auth) {
      await this.prisma.auth.update({
        where: { userId: user.id },
        data: { password: hashedPassword },
      });
    } else {
      await this.prisma.auth.create({
        data: {
          userId: user.id,
          type: 'password',
          provider: 'self',
          password: hashedPassword,
        },
      });
    }

    await this.prisma.verificationToken.update({
      where: { id: tokenRecord.id },
      data: {
        status: 'verified',
        verifiedAt: now,
      },
    });

    this.logger.log(`[Auth:ResetPassword:Success] userId=${user.id}`);

    return {
      ok: true,
      message: 'Password updated successfully.',
    };
  }

  private hashResetCode(email: string, code: string): string {
    return createHash('sha256').update(`${email}:${code}`).digest('hex');
  }

  private async sendPasswordResetEmail(
    toEmail: string,
    code: string,
    firstName?: string | null,
  ): Promise<void> {
    const apiKey = this.env.RESEND_API_KEY;
    const fromEmail = this.env.EMAIL_FROM;

    if (!apiKey) {
      this.logger.warn(
        `[Auth:ForgotPassword] RESEND_API_KEY not set — dev reset code for ${toEmail}: ${code}`,
      );
      return;
    }

    try {
      const greeting = firstName ? `Hi ${firstName},` : 'Hi,';
      const response = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from: fromEmail,
          to: [toEmail],
          subject: 'Your iKeen password reset code',
          html: `<p>${greeting}</p><p>Use the 6-digit code below to reset your iKeen password. It expires in 15 minutes.</p><p style="font-size:24px;font-weight:700;letter-spacing:6px;">${code}</p><p>If you did not request this, you can safely ignore this email.</p>`,
        }),
      });

      if (!response.ok) {
        const errBody = await response.text().catch(() => '');
        this.logger.error(
          `[Auth:ForgotPassword] Resend API failed (${response.status}): ${errBody}`,
        );
      }
    } catch (err) {
      this.logger.error(
        `[Auth:ForgotPassword] Failed to dispatch reset email to ${toEmail}:`,
        err,
      );
    }
  }

  private generateToken(
    userId: string,
    email: string,
    username: string,
  ): string {
    return this.jwtService.sign({
      sub: userId,
      email,
      username,
    });
  }
}
