import { getToolMutatedEntities } from '../sync/sync-events.constants.js';
import {
  Inject,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import {
  convertToModelMessages,
  pipeAgentUIStreamToResponse,
  pruneMessages,
  stepCountIs,
  ToolLoopAgent,
} from 'ai';
import type { ServerResponse } from 'node:http';
import { PrismaService } from '../../prisma/prisma.service.js';
import { AblyService } from '../ably/ably.service.js';
import { AgentProviderService } from './agent-provider.service.js';
import { createAgentLifecycle } from './agent-lifecycle.js';
import {
  buildToolContext,
  ikeenAgentCallOptionsSchema,
} from './call-options.js';
import { buildIkeenInstructions } from './prompts/index.js';
import { createIkeenTools, type IkeenTools } from './tools/index.js';

import { ChatPersistenceService } from './chat-persistence.service.js';
import { ComposioService } from './composio.service.js';
import { WebResearchService } from './web-research.service.js';
import {
  latestUserMessage,
  normalizeUiMessages,
  textFromMessage,
} from './chat-messages.js';
import { prepareMessagesForModel } from './chat-attachments.js';
import type { UIMessage } from 'ai';
import { EnvService } from '../../config/env.service.js';
import {
  AGENT_CONTEXT_MESSAGE_LIMIT,
  DEFAULT_AGENT_MAX_STEPS,
} from './agent-config.js';
import { NotesToolService } from '../notes/notes-tool.service.js';
import { FoldersToolService } from '../folders/folders-tool.service.js';
import { RemindersToolService } from '../reminders/reminders-tool.service.js';
import { MediaService } from '../media/media.service.js';
import type { JobsService } from '../jobs/jobs.service.js';
import { JOBS_SERVICE_TOKEN } from '../jobs/jobs.tokens.js';

@Injectable()
export class AgentService {
  private readonly logger = new Logger(AgentService.name);
  private readonly tools: IkeenTools;
  private readonly toolNames: (keyof IkeenTools)[];

  constructor(
    private readonly prisma: PrismaService,
    private readonly ably: AblyService,
    private readonly providerService: AgentProviderService,
    private readonly chatPersistence: ChatPersistenceService,
    private readonly env: EnvService,
    private readonly webResearch: WebResearchService,
    private readonly composio: ComposioService,
    private readonly notesToolService: NotesToolService,
    private readonly foldersToolService: FoldersToolService,
    private readonly remindersToolService: RemindersToolService,
    @Optional() private readonly mediaService?: MediaService,
    @Optional()
    @Inject(JOBS_SERVICE_TOKEN)
    private readonly jobsService?: JobsService,
  ) {
    this.tools = createIkeenTools({
      chatPersistence: this.chatPersistence,
      webResearch: this.webResearch,
      notesToolService: this.notesToolService,
      foldersToolService: this.foldersToolService,
      remindersToolService: this.remindersToolService,
      mediaService: this.mediaService,
      jobsService: this.jobsService,
    });
    this.toolNames = Object.keys(this.tools) as (keyof IkeenTools)[];
    this.logger.log('Ikeen AgentService initialized with tool registry');
  }

  /**
   * Returns the registered tools for the agent.
   */
  getTools(): IkeenTools {
    return this.tools;
  }

  /**
   * Executes the agent loop and pipes the SSE/UI stream directly to the Express ServerResponse.
   */
  async streamChatToResponse({
    userId,
    conversationId,
    messages,
    userTimezone,
    response,
  }: {
    userId: string;
    conversationId?: string;
    messages: UIMessage[];
    userTimezone?: string;
    response: ServerResponse;
  }): Promise<void> {
    // 1. Load user profile, existing conversation (if any), and memories in parallel
    const [user, existingChat, memories] = await Promise.all([
      this.prisma.user.findUnique({
        where: { id: userId },
        select: { firstName: true, username: true },
      }),
      conversationId
        ? this.chatPersistence.getChatById({ id: conversationId })
        : Promise.resolve(null),
      this.chatPersistence.listMemoriesForUser(userId),
    ]);

    if (!user) {
      throw new NotFoundException('User workspace profile not found');
    }

    let chat = existingChat;
    let isNew = false;
    if (!chat) {
      chat = await this.chatPersistence.createChat({
        id: conversationId,
        userId,
        title: 'New Brainstorm',
      });
      isNew = true;
    } else if (chat.userId !== userId) {
      throw new NotFoundException('Conversation not found or access denied');
    }

    const activeConversationId = chat.id;
    const initialTitle = chat.title || 'New Brainstorm';
    const allowedMediaOrigin = this.env.MEDIADOCK_URL;

    let titlePromise: Promise<string> | null = null;

    // 2. Either merge client-side tool outputs (e.g. askUserQuestions) OR persist incoming user message
    const lastIncoming = messages[messages.length - 1];
    const isClientToolContinuation =
      lastIncoming?.role === 'assistant' &&
      (await this.chatPersistence.mergeClientToolOutputs({
        conversationId: activeConversationId,
        assistantMessage: lastIncoming,
      }));

    if (!isClientToolContinuation) {
      const lastUserMessage = latestUserMessage(messages, { allowedMediaOrigin });

      if (lastUserMessage) {
        await this.chatPersistence.saveMessages({
          conversationId: activeConversationId,
          messages: [lastUserMessage],
        });

        // 3. Initiate non-blocking semantic title generation if this is a new conversation
        if (isNew) {
          const userText = textFromMessage(lastUserMessage);
          if (userText) {
            titlePromise = this.chatPersistence.generateTitleFromPrompt({
              prompt: userText,
            });
          }
        }
      }
    }

    const maxSteps = this.env.AGENT_MAX_STEPS ?? DEFAULT_AGENT_MAX_STEPS;
    const webResearch = this.webResearch.isEnabled();
    const [session, stored] = await Promise.all([
      this.composio.getSessionTools(userId, chat.composioSessionId),
      this.chatPersistence.getConversationWithMessages(
        userId,
        activeConversationId,
        { limit: AGENT_CONTEXT_MESSAGE_LIMIT },
      ),
    ]);

    if (session.sessionId && session.sessionId !== chat.composioSessionId) {
      try {
        await this.chatPersistence.updateComposioSessionId({
          conversationId: activeConversationId,
          sessionId: session.sessionId,
        });
      } catch (error) {
        const message =
          error instanceof Error ? error.message : 'unknown error';
        this.logger.warn(
          `Failed to persist Composio session for convId=${activeConversationId}: ${message}`,
        );
      }
    }

    const hasConnectedApps = Object.keys(session.tools).length > 0;
    const instructions = buildIkeenInstructions({
      firstName: user.firstName,
      username: user.username,
      memories,
      maxSteps,
      webResearch,
      hasConnectedApps,
      today: webResearch ? new Date().toISOString().slice(0, 10) : undefined,
    });

    const agent = new ToolLoopAgent({
      id: 'ikeen-agent',
      model: this.providerService.getChatModel(),
      instructions,
      tools: {
        ...this.tools,
        ...session.tools,
      },
      maxOutputTokens: 8192,
      toolsContext: buildToolContext(
        this.toolNames,
        userId,
        activeConversationId,
        userTimezone,
      ),
      stopWhen: [stepCountIs(maxSteps)],
      callOptionsSchema: ikeenAgentCallOptionsSchema,
      prepareCall: ({ prompt, ...settings }) => ({
        ...settings,
        prompt: Array.isArray(prompt)
          ? pruneMessages({
              messages: prompt,
              reasoning: 'before-last-message',
              toolCalls: 'before-last-2-messages',
              emptyMessages: 'remove',
            })
          : prompt,
      }),
      ...createAgentLifecycle(this.logger, maxSteps),
    });

    const normalizedStored = normalizeUiMessages(stored.messages);
    const modelUiMessages = await prepareMessagesForModel(normalizedStored, {
      allowedMediaOrigin,
      logger: this.logger,
    });

    await pipeAgentUIStreamToResponse({
      response,
      agent,
      uiMessages: modelUiMessages,
      options: {
        userId,
        conversationId: activeConversationId,
        ...(userTimezone ? { userTimezone } : {}),
      },
      headers: {
        'X-Agent-Conversation-Id': activeConversationId,
        'X-Agent-Conversation-Title': encodeURIComponent(initialTitle),
      },
      onEnd: async ({ messages: completedMessages, responseMessage }) => {
        try {
          if (titlePromise) {
            try {
              const resolvedTitle = await titlePromise;
              await this.chatPersistence.updateTitle({
                conversationId: activeConversationId,
                title: resolvedTitle,
              });
            } catch (err) {
              this.logger.warn(
                `Failed to resolve titlePromise for convId=${activeConversationId}: ${err}`,
              );
            }
          }

          // Persist only newly generated assistant/tool messages; keep stored user URL parts intact
          const storedIds = new Set(stored.messages.map((m) => m.id));
          const toPersist = completedMessages.filter(
            (m) => m.role !== 'user' || !storedIds.has(m.id),
          );

          await this.chatPersistence.persistChat({
            conversationId: activeConversationId,
            initialMessages: stored.messages,
            messages: toPersist,
          });

          // Consolidated real-time sync invalidation ping scoped to current turn
          const turnMessages = responseMessage
            ? [responseMessage]
            : completedMessages.slice(-1);
          const mutatedEntities = this.extractMutatedEntities(turnMessages);
          if (mutatedEntities.size > 0) {
            const entities = Array.from(mutatedEntities);
            this.logger.log(
              `Dispatching consolidated sync invalidation for user ${userId}: [${entities.join(', ')}]`,
            );
            await this.ably.publishInvalidation(userId, entities);
          }
        } catch (error) {
          this.logger.error(
            `Failed to persist completed chat for convId=${activeConversationId}`,
            error,
          );
        }
      },
    });
  }

  /**
   * Executes a budgeted, non-streaming headless agent turn for a ScheduledJob
   * and appends the resulting assistant message to the job's bound conversation.
   */
  async runHeadlessTurn({
    userId,
    conversationId,
    prompt,
    timezone,
  }: {
    userId: string;
    conversationId: string;
    prompt: string;
    timezone?: string;
  }): Promise<{ text: string }> {
    const [user, memories, stored] = await Promise.all([
      this.prisma.user.findUnique({
        where: { id: userId },
        select: { firstName: true, username: true },
      }),
      this.chatPersistence.listMemoriesForUser(userId),
      this.chatPersistence.getConversationWithMessages(userId, conversationId, {
        limit: 12,
      }),
    ]);

    if (!user) {
      throw new NotFoundException('User workspace profile not found');
    }

    const headlessMaxSteps = 6;
    const webResearch = this.webResearch.isEnabled();
    const instructions = buildIkeenInstructions({
      firstName: user.firstName,
      username: user.username,
      memories,
      maxSteps: headlessMaxSteps,
      webResearch,
      hasConnectedApps: false,
      today: new Date().toISOString().slice(0, 10),
    });

    // Exclude client-interactive tools (askUserQuestions) so headless runs never stall
    const { askUserQuestions: _ignored, ...headlessTools } = this.tools;
    const headlessToolNames = Object.keys(headlessTools) as (keyof typeof headlessTools)[];

    const agent = new ToolLoopAgent({
      id: 'ikeen-agent-headless',
      model: this.providerService.getChatModel(),
      instructions,
      tools: headlessTools,
      maxOutputTokens: 2048,
      toolsContext: buildToolContext(
        headlessToolNames,
        userId,
        conversationId,
        timezone,
      ),
      stopWhen: [stepCountIs(headlessMaxSteps)],
      callOptionsSchema: ikeenAgentCallOptionsSchema,
      ...createAgentLifecycle(this.logger, headlessMaxSteps),
    });

    const historyMessages = await convertToModelMessages(
      normalizeUiMessages(stored.messages),
    );

    const result = await agent.generate({
      messages: [
        ...historyMessages,
        { role: 'user', content: prompt },
      ],
      options: {
        userId,
        conversationId,
        ...(timezone ? { userTimezone: timezone } : {}),
      },
    });

    const assistantText = result.text?.trim() || 'Completed scheduled task.';
    const assistantMsg: UIMessage = {
      id: `sched-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      role: 'assistant',
      parts: [{ type: 'text', text: assistantText }],
    };

    await this.chatPersistence.saveMessages({
      conversationId,
      messages: [assistantMsg],
    });

    return { text: assistantText };
  }

  /**
   * Scans completed messages from an agent turn to discover which database entities
   * (e.g. notes, folders) were mutated by successfully executed tools.
   */
  extractMutatedEntities(messages: UIMessage[]): Set<string> {
    const mutated = new Set<string>();

    const recordMutation = (toolName: string, result: unknown) => {
      if (
        !result ||
        typeof result !== 'object' ||
        (result as { ok?: boolean }).ok !== true
      ) {
        return;
      }

      const entities = getToolMutatedEntities(toolName);
      for (const e of entities) {
        mutated.add(e);
      }
    };

    for (const msg of messages) {
      if (Array.isArray(msg.parts)) {
        for (const part of msg.parts) {
          const p = part as Record<string, unknown>;
          if (typeof p.type === 'string' && p.type.startsWith('tool-')) {
            const toolName = p.type.replace(/^tool-/, '');
            const result = p.output ?? p.result;
            if (p.state !== 'error' && p.state !== 'output-error') {
              recordMutation(toolName, result);
            }
          }
        }
      }
    }

    return mutated;
  }

  /**
   * Retrieves conversation threads for an authenticated user.
   */
  async listConversations(userId: string, limit?: number, offset?: number) {
    return this.chatPersistence.listConversations(userId, limit, offset);
  }

  /**
   * Retrieves a single conversation thread with rehydrated messages.
   */
  async getConversation(userId: string, conversationId: string) {
    return this.chatPersistence.getConversationWithMessages(userId, conversationId);
  }

  /**
   * Deletes a conversation thread.
   */
  async deleteConversation(userId: string, conversationId: string) {
    return this.chatPersistence.deleteConversation(userId, conversationId);
  }
}
