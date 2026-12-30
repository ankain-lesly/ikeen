import { Injectable } from '@nestjs/common';
import { type EnvConfig, validateEnv } from './env.schema.js';

@Injectable()
export class EnvService implements EnvConfig {
  readonly NODE_ENV: 'development' | 'production' | 'test';
  readonly PORT: number;
  readonly DATABASE_URL?: string;
  readonly JWT_SECRET: string;
  readonly JWT_EXPIRES_IN: string;
  readonly ABLY_API_KEY?: string;
  readonly AI_PROVIDER: 'openrouter' | 'openai';
  readonly OPENROUTER_API_KEY?: string;
  readonly OPENAI_API_KEY?: string;
  readonly AI_CHAT_MODEL: string;
  readonly AI_EMBEDDING_MODEL: string;
  readonly AGENT_MAX_STEPS: number;
  readonly TAVILY_API_KEY: string;
  readonly COMPOSIO_API_KEY: string;
  readonly SITE_URL: string;
  readonly API_URL: string;
  readonly MCP_ALLOWED_ORIGINS?: string;
  readonly MCP_ALLOW_APP_JWT: boolean;
  readonly MEDIADOCK_URL: string;
  readonly MEDIADOCK_API_KEY: string;
  readonly MEDIADOCK_API_SECRET: string;
  readonly IMAGE_SERVICE_URL: string;
  readonly IMAGE_SERVICE_API_KEY: string;
  readonly RESEND_API_KEY?: string;
  readonly EMAIL_FROM: string;
  readonly QSTASH_URL?: string;
  readonly QSTASH_TOKEN?: string;
  readonly QSTASH_CURRENT_SIGNING_KEY?: string;
  readonly QSTASH_NEXT_SIGNING_KEY?: string;

  constructor() {
    const validated = validateEnv(process.env);
    Object.assign(this, validated);
  }

  get isProduction(): boolean {
    return this.NODE_ENV === 'production';
  }

  get isDevelopment(): boolean {
    return this.NODE_ENV === 'development';
  }

  get isTest(): boolean {
    return this.NODE_ENV === 'test';
  }

  get mcpAllowedOrigins(): string[] | undefined {
    if (!this.MCP_ALLOWED_ORIGINS) return undefined;
    return this.MCP_ALLOWED_ORIGINS.split(',')
      .map((o) => o.trim())
      .filter(Boolean);
  }

  getMcpResourceUrl(): string {
    return `${this.API_URL.replace(/\/$/, '')}/mcp`;
  }

  getMcpDocsUrl(): string {
    // return `${this.SITE_URL.replace(/\/$/, '')}/docs/mcp`;
    return `${this.SITE_URL.replace(/\/$/, '')}/mcp`;
  }

  getShareUrl(slug: string): string {
    return `${this.SITE_URL.replace(/\/$/, '')}/share/${slug}`;
  }

  getScheduledJobExecuteUrl(): string {
    return `${this.API_URL.replace(/\/$/, '')}/api/v1/jobs/scheduled/execute`;
  }
}
