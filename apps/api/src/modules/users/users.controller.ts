import { Controller, Get, Param, Query, UseGuards } from '@nestjs/common';
import type { UserRole, UserStatus } from '@repo/types/users';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { AdminGuard } from '../auth/guards/admin.guard.js';
import { UsersService } from './users.service.js';

@Controller('admin/users')
@UseGuards(JwtAuthGuard, AdminGuard)
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Get()
  async listUsers(
    @Query('page') page?: string,
    @Query('limit') limit?: string,
    @Query('search') search?: string,
    @Query('type') type?: UserRole,
    @Query('status') status?: UserStatus,
  ) {
    return this.usersService.listUsers({
      page: page ? parseInt(page, 10) : undefined,
      limit: limit ? parseInt(limit, 10) : undefined,
      search,
      type,
      status,
    });
  }

  @Get(':id')
  async getUserDetail(@Param('id') id: string) {
    return this.usersService.getUserDetail(id);
  }
}
