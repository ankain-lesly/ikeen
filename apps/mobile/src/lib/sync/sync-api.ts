import { apiClient } from '../api/api-client';
import { useAuthStore } from '../auth/auth-store';
import type {
  SyncPushPayload,
  SyncPushResponse,
  SyncPullResponse,
  SyncStatusResponse,
  RealtimeAuthResponse,
} from '@repo/types';

export type {
  SyncPushPayload,
  SyncPushResponse,
  SyncPullResponse,
  SyncStatusResponse,
  RealtimeAuthResponse,
};

export const syncApi = {
  push: async (payload: SyncPushPayload): Promise<SyncPushResponse> => {
    const token = useAuthStore.getState().token;
    if (!token) throw new Error('Cannot sync: User not authenticated');
    return await apiClient.post<SyncPushResponse>('/sync/push', payload, { token });
  },

  status: async (since?: string | null): Promise<SyncStatusResponse> => {
    const token = useAuthStore.getState().token;
    if (!token) throw new Error('Cannot sync: User not authenticated');
    const endpoint = since
      ? `/sync/status?since=${encodeURIComponent(since)}`
      : '/sync/status';
    return await apiClient.get<SyncStatusResponse>(endpoint, { token });
  },

  pull: async (since?: string | null): Promise<SyncPullResponse> => {
    const token = useAuthStore.getState().token;
    if (!token) throw new Error('Cannot sync: User not authenticated');
    const endpoint = since ? `/sync/pull?since=${encodeURIComponent(since)}` : '/sync/pull';
    return await apiClient.get<SyncPullResponse>(endpoint, { token });
  },

  getRealtimeAuth: async (): Promise<RealtimeAuthResponse> => {
    const token = useAuthStore.getState().token;
    if (!token) throw new Error('Cannot authenticate Ably: User not authenticated');
    return await apiClient.get<RealtimeAuthResponse>('/sync/realtime-auth', { token });
  },
};
