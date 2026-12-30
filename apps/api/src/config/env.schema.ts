import { z } from 'zod';

export const envSchema = z.object({
  NODE_ENV: z
    .enum(['development', 'production', 'test'])
    .default('development'),
  PORT: z.coerce.number().default(3000),

  // Database
  DATABASE_URL: z.string().optional(),

  // Auth & Security
  JWT_SECRET: z.string().min(16),
  JWT_EXPIRES_IN: z.string().default('7d'),

  // Realtime (Ably)
  ABLY_API_KEY: z.string().optional(),

  // AI & Agent
  AI_PROVIDER: z.enum(['openrouter', 'openai']).default('openrouter'),
  OPENROUTER_API_KEY: z.string().optional(),
  OPENAI_API_KEY: z.string().optional(),
  AI_CHAT_MODEL: z.string().default('google/gemini-2.5-flash'),
  AI_EMBEDDING_MODEL: z.string().default('text-embedding-3-small'),
  AGENT_MAX_STEPS: z.coerce
    .number()
    .int()
    .min(4)
    .max(16)
    .default(10),
  TAVILY_API_KEY: z.string(),
  COMPOSIO_API_KEY: z.string().min(1),

  // Application & API URLs (Strict, required without defaults)
  SITE_URL: z.url(),
  API_URL: z.url(),

  // MCP Configuration
  MCP_ALLOWED_ORIGINS: z.string().optional(),
  MCP_ALLOW_APP_JWT: z.coerce.boolean().default(false),

  // Media & Storage (Mediadock)
  MEDIADOCK_URL: z.url(),
  MEDIADOCK_API_KEY: z.string(),
  MEDIADOCK_API_SECRET: z.string(),

  // Image Generation
  IMAGE_SERVICE_URL: z.url(),
  IMAGE_SERVICE_API_KEY: z.string(),

  // Email (Resend)
  RESEND_API_KEY: z.string().trim().optional(),
  EMAIL_FROM: z
    .string()
    .trim()
    .min(1)
    .default('iKeen <noreply@ikeen.leslychuo.me>'),

  // Scheduled Jobs (Upstash QStash)
  QSTASH_URL: z.string().trim().optional(),
  QSTASH_TOKEN: z.string().trim().optional(),
  QSTASH_CURRENT_SIGNING_KEY: z.string().trim().optional(),
  QSTASH_NEXT_SIGNING_KEY: z.string().trim().optional(),
});

export type EnvConfig = z.infer<typeof envSchema>;

export function validateEnv(config: Record<string, unknown>): EnvConfig {
  const result = envSchema.safeParse(config);

  if (!result.success) {
    const formattedErrors = result.error.issues
      .map((err) => `  - ${err.path.join('.')}: ${err.message}`)
      .join('\n');
    throw new Error(
      `\n❌ Invalid Environment Configuration:\n${formattedErrors}\n`,
    );
  }

  return result.data;
}
