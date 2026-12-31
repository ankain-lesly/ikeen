import {
  useMutation,
  useQuery,
  useQueryClient,
  useInfiniteQuery,
  type InfiniteData,
} from '@tanstack/react-query';
import { agentApi } from '@/lib/api/agent.api';
import { useAuthStore } from '@/lib/auth/auth-store';
import { toast } from '@/lib/toast';
import type {
  ChatConversationDetail,
  ChatConversationsResponse,
} from '@repo/types';

export const agentQueryKeys = {
  all: ['agent'] as const,
  conversations: () => [...agentQueryKeys.all, 'conversations'] as const,
  conversation: (id: string) =>
    [...agentQueryKeys.all, 'conversation', id] as const,
};

export function useConversationQuery(id: string | undefined) {
  const { token } = useAuthStore();

  return useQuery<ChatConversationDetail>({
    queryKey: agentQueryKeys.conversation(id ?? ''),
    queryFn: () => agentApi.getConversation(id!, token!),
    enabled: Boolean(id && token),
    staleTime: 30_000,
  });
}

export function useInfiniteConversations(pageSize = 20) {
  const { token } = useAuthStore();

  return useInfiniteQuery({
    queryKey: [...agentQueryKeys.conversations(), 'infinite', pageSize],
    queryFn: async ({ pageParam = 0 }) => {
      if (!token) return { conversations: [], total: 0 };
      return agentApi.listConversations(token, pageSize, pageParam);
    },
    initialPageParam: 0,
    getNextPageParam: (lastPage, allPages) => {
      const loadedCount = allPages.reduce(
        (sum, p) => sum + (p.conversations?.length ?? 0),
        0
      );
      return loadedCount < (lastPage?.total ?? 0) ? loadedCount : undefined;
    },
    enabled: Boolean(token),
  });
}

export function useDeleteConversationMutation() {
  const queryClient = useQueryClient();
  const { token } = useAuthStore();

  return useMutation({
    mutationFn: async ({ id }: { id: string; title?: string }) => {
      if (!token) throw new Error('Authentication required');
      return agentApi.deleteConversation(id, token);
    },
    onSuccess: (_, variables) => {
      queryClient.setQueriesData<InfiniteData<ChatConversationsResponse>>(
        { queryKey: [...agentQueryKeys.conversations(), 'infinite'] },
        (old) => {
          if (!old) return old;
          return {
            ...old,
            pages: old.pages.map((page) => ({
              ...page,
              total: Math.max(0, (page.total ?? 0) - 1),
              conversations: (page.conversations ?? []).filter(
                (item) => item.id !== variables.id
              ),
            })),
          };
        }
      );
      queryClient.invalidateQueries({ queryKey: agentQueryKeys.conversations() });
      toast.success('Conversation deleted');
    },
    onError: (err) => {
      console.log('[🚨] Delete conversation failed:', err);
      toast.error('Failed to delete conversation');
    },
  });
}
