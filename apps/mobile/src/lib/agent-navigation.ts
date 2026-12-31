import { router } from "expo-router";

export interface AgentHandoffAttachment {
  url: string;
  mediaType: string;
  filename: string;
}

export interface AgentHandoff {
  prompt?: string;
  attachment?: AgentHandoffAttachment;
}

export interface OpenAgentChatOptions {
  conversationId?: string;
  prompt?: string;
  attachment?: AgentHandoffAttachment;
  replace?: boolean;
}

let pendingHandoff: AgentHandoff | null = null;
const listeners = new Set<() => void>();

export function consumeAgentHandoff(): AgentHandoff | null {
  const next = pendingHandoff;
  pendingHandoff = null;
  return next;
}

export function subscribeAgentHandoff(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/**
 * Single centralized entry point for opening iKeen chat across the app.
 * - No `conversationId` -> opens New Chat (`/agent`)
 * - With `conversationId` -> opens existing conversation (`/agent/[id]`)
 * - Any `prompt` is sent automatically once the target screen is ready.
 */
export function openAgentChat(options?: OpenAgentChatOptions): void {
  if (options?.prompt || options?.attachment) {
    pendingHandoff = {
      prompt: options.prompt,
      attachment: options.attachment,
    };
    listeners.forEach((fn) => fn());
  }

  const href = options?.conversationId
    ? (`/agent/${options.conversationId}` as const)
    : ("/agent" as const);

  if (options?.replace) {
    router.replace(href);
  } else {
    router.push(href);
  }
}
