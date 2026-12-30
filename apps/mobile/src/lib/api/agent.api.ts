import { File } from 'expo-file-system';
import { fetch as expoFetch } from 'expo/fetch';
import { API_BASE_URL, request } from './api-client';
import type {
  ChatConversationsResponse,
  ChatConversationDetail,
} from '@repo/types';
import {
  classifyChatAttachmentKind,
  getChatAttachmentMaxBytes,
} from '@repo/utils';

export interface UploadedChatAttachment {
  id: string;
  url: string;
  filename: string;
  mediaType: string;
  size?: number;
}

export interface UploadChatAttachmentParams {
  uri: string;
  filename: string;
  mediaType: string;
  size?: number;
  token: string;
  signal?: AbortSignal;
}

function formatLimit(bytes: number): string {
  return bytes >= 1024 * 1024
    ? `${Math.round(bytes / (1024 * 1024))} MB`
    : `${Math.round(bytes / 1024)} KB`;
}

export async function uploadChatAttachment({
  uri,
  filename,
  mediaType,
  size,
  token,
  signal,
}: UploadChatAttachmentParams): Promise<UploadedChatAttachment> {
  const kind = classifyChatAttachmentKind(mediaType);
  if (!kind) {
    throw new Error(`Unsupported file type (${mediaType || 'unknown'})`);
  }

  const maxBytes = getChatAttachmentMaxBytes(kind);
  if (typeof size === 'number' && size > maxBytes) {
    throw new Error(`File exceeds ${formatLimit(maxBytes)} limit`);
  }

  const form = new FormData();
  form.append('file', new File(uri), filename);
  form.append('folder', 'chat');

  const res = await expoFetch(`${API_BASE_URL}/media/upload`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
    },
    body: form,
    signal,
  });

  if (!res.ok) {
    if (res.status === 413) {
      throw new Error(`File exceeds ${formatLimit(maxBytes)} limit`);
    }
    throw new Error(`Upload failed (${res.status})`);
  }

  const json = (await res.json()) as {
    data?: {
      id?: string;
      url?: string;
      original_filename?: string;
      filename?: string;
      mime_type?: string;
      size?: number;
    };
  };

  const url = json?.data?.url;
  if (!url) {
    throw new Error('Missing uploaded media URL');
  }

  return {
    id: json.data?.id ?? filename,
    url,
    filename: json.data?.original_filename ?? json.data?.filename ?? filename,
    mediaType: json.data?.mime_type ?? mediaType,
    size: json.data?.size ?? size,
  };
}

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
