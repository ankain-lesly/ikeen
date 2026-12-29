import { request } from './api-client';
import type {
  ChatConversationsResponse,
  ChatConversationDetail,
} from '@repo/types';

export const agentApi = {
  listConversations: (
    token?: string | null,
    limit = 20,
    offset = 0
  ): Promise<ChatConversationsResponse> =>
    request<ChatConversationsResponse>(
      `/agent/conversations?limit=${limit}&offset=${offset}`,
      { token }
    ),

  getConversation: (
    id: string,
    token?: string | null
  ): Promise<ChatConversationDetail> =>
    request<ChatConversationDetail>(`/agent/conversations/${id}`, {
      token,
    }),

  deleteConversation: (
    id: string,
    token?: string | null
  ): Promise<{ ok: boolean; conversationId: string }> =>
    request<{ ok: boolean; conversationId: string }>(
      `/agent/conversations/${id}`,
      { method: 'DELETE', token }
    ),
};
