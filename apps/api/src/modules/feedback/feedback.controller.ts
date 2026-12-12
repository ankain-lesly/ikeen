import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { AdminGuard } from '../auth/guards/admin.guard.js';
import { OptionalJwtAuthGuard } from './optional-jwt-auth.guard.js';
import { FeedbackService } from './feedback.service.js';
import { CreateFeedbackDto } from './dto/create-feedback.dto.js';
import { ListFeedbackQueryDto } from './dto/list-feedback-query.dto.js';
import { UpdateFeedbackStatusDto } from './dto/update-feedback-status.dto.js';

interface OptionalAuthenticatedRequest {
  user?: {
    id: string;
    email: string;
  } | null;
}

@Controller()
export class FeedbackController {
  constructor(private readonly feedbackService: FeedbackService) {}

  @Post('feedback')
  @UseGuards(OptionalJwtAuthGuard)
  @HttpCode(HttpStatus.CREATED)
  async create(
    @Req() req: OptionalAuthenticatedRequest,
    @Body() dto: CreateFeedbackDto,
  ) {
    return this.feedbackService.create(req.user?.id ?? null, dto);
  }

  @Get('admin/feedback')
  @UseGuards(JwtAuthGuard, AdminGuard)
  async findAllAdmin(@Query() query: ListFeedbackQueryDto) {
    return this.feedbackService.findAllAdmin(query);
  }

  @Patch('admin/feedback/:id')
  @UseGuards(JwtAuthGuard, AdminGuard)
  async updateStatus(
    @Param('id') id: string,
    @Body() dto: UpdateFeedbackStatusDto,
  ) {
    return this.feedbackService.updateStatus(id, dto.status);
  }

  @Delete('admin/feedback/:id')
  @UseGuards(JwtAuthGuard, AdminGuard)
  async remove(@Param('id') id: string) {
    return this.feedbackService.remove(id);
  }
}
