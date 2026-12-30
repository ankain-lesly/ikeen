import { Injectable, Logger } from '@nestjs/common';
import { createOpenRouter } from '@openrouter/ai-sdk-provider';
import { createOpenAI } from '@ai-sdk/openai';
import type { LanguageModel } from 'ai';
import { EnvService } from '../../config/env.service.js';

@Injectable()
export class AgentProviderService {
  private readonly logger = new Logger(AgentProviderService.name);
  private cachedChatModel: LanguageModel | null = null;

  constructor(private readonly env: EnvService) {}

  /**
   * Resolves and caches the configured chat LanguageModel.
   */
  getChatModel(): LanguageModel {
    if (this.cachedChatModel) {
      return this.cachedChatModel;
    }

    const provider = this.env.AI_PROVIDER;
    const modelName = this.env.AI_CHAT_MODEL;

    if (provider === 'openai' && this.env.OPENAI_API_KEY) {
      const openai = createOpenAI({ apiKey: this.env.OPENAI_API_KEY });
      this.logger.debug(`Using OpenAI chat model: ${modelName}`);
      this.cachedChatModel = openai.chat(modelName) as unknown as LanguageModel;
      return this.cachedChatModel;
    }

    const openrouter = createOpenRouter({
      apiKey: this.env.OPENROUTER_API_KEY,
    });
    this.logger.debug(`Using OpenRouter chat model: ${modelName}`);
    this.cachedChatModel = openrouter.chat(modelName) as unknown as LanguageModel;
    return this.cachedChatModel;
  }
}
