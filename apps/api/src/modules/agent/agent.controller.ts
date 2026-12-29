import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Query,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import type { Response } from 'express';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { AgentRateLimitGuard } from './agent-rate-limit.guard.js';
import { AgentService } from './agent.service.js';
import { ChatAgentDto } from './dto/chat-agent.dto.js';
import { type AuthenticatedRequest } from '../auth/jwt.strategy.js';

@Controller('agent')
@UseGuards(JwtAuthGuard)
export class AgentController {
  constructor(
    private readonly agentService: AgentService,
    private readonly rateLimitGuard: AgentRateLimitGuard,
  ) {}

  /**
   * Health and capability status check for the agent module.
   */
  @Get('status')
  getStatus() {
    const tools = this.agentService.getTools();
    return {
      status: 'active',
      agent: 'ikeen-agent',
      tools: Object.keys(tools),
    };
  }

  /**
   * Streams an agent chat turn over SSE at POST /agent/chat.
   */
  @Post('chat')
  @UseGuards(AgentRateLimitGuard)
  @HttpCode(HttpStatus.OK)
  async chat(
    @Req() req: AuthenticatedRequest,
    @Body() dto: ChatAgentDto,
    @Res() res: Response,
  ) {
    try {
      await this.agentService.streamChatToResponse({
        userId: req.user.id,
        conversationId: dto.conversationId,
        messages: dto.messages,
        response: res,
      });
    } finally {
      this.rateLimitGuard.releaseStream(req.user.id);
    }
  }

  /**
   * Lists conversations for the authenticated user.
   */
  @Get('conversations')
  async listConversations(
    @Req() req: AuthenticatedRequest,
    @Query('limit') limit?: string,
    @Query('offset') offset?: string,
  ) {
    return this.agentService.listConversations(
      req.user.id,
      limit ? parseInt(limit, 10) : undefined,
      offset ? parseInt(offset, 10) : undefined,
    );
  }

  /**
   * Retrieves a single conversation thread with full message history.
   */
  @Get('conversations/:id')
  async getConversation(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
  ) {
    return this.agentService.getConversation(req.user.id, id);
  }

  /**
   * Deletes a conversation thread.
   */
  @Delete('conversations/:id')
  @HttpCode(HttpStatus.OK)
  async deleteConversation(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
  ) {
    return this.agentService.deleteConversation(req.user.id, id);
  }
}
