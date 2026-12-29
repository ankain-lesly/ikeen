export type ChatRole = 'user' | 'assistant' | 'system';

export interface ChatUIMessagePart {
  type: string;
  text?: string;
  url?: string;
  mediaType?: string;
  filename?: string;
  toolCallId?: string;
  toolName?: string;
  state?: string;
  input?: unknown;
  output?: unknown;
  errorText?: string;
  [key: string]: unknown;
}

export interface ChatUIMessage {
  id: string;
  role: ChatRole;
  parts: ChatUIMessagePart[];
  createdAt?: string | Date;
}

export interface ChatConversationLastMessage {
  content: string;
  role: string;
  createdAt: string;
}

export interface ChatConversationSummary {
  id: string;
  title: string;
  createdAt: string;
  updatedAt: string;
  messageCount?: number;
  lastMessage?: ChatConversationLastMessage | null;
}

export interface ChatConversationDetail {
  id: string;
  title: string;
  createdAt: string;
  updatedAt: string;
  messages: ChatUIMessage[];
}

export interface ChatConversationsResponse {
  conversations: ChatConversationSummary[];
  total: number;
  limit?: number;
  offset?: number;
}
