import {
  useInfiniteQuery,
  useQuery,
  useQueryClient,
  type InfiniteData,
} from '@tanstack/react-query';
import { apiClient } from './api-client';
import { useAuthStore } from '@/lib/auth/auth-store';
import type { AuditLog, AuditLogsResponse, AuditSeverity } from './audit.api';

export interface NoteHistoryFilters {
  limit?: number;
  search?: string;
  action?: string;
}

const PAGE_SIZE = 50;

export const NOTE_HISTORY_QUERY_KEYS = {
  all: ['note-history'] as const,
  list: (noteId: string, filters: Omit<NoteHistoryFilters, 'page'>) =>
    [...NOTE_HISTORY_QUERY_KEYS.all, noteId, filters] as const,
  entry: (noteId: string, logId: string) =>
    [...NOTE_HISTORY_QUERY_KEYS.all, noteId, 'entry', logId] as const,
};

/**
 * Fetches audit logs for a specific note and its blocks (resourceType=note, resourceId=noteId, includeBlocks=true).
 */
export function useNoteLogs(
  noteId: string,
  filters: Omit<NoteHistoryFilters, 'page'> = {},
  enabled = true,
) {
  const { token } = useAuthStore();

  return useInfiniteQuery({
    queryKey: NOTE_HISTORY_QUERY_KEYS.list(noteId, filters),
    initialPageParam: 1,
    queryFn: async ({ pageParam }): Promise<AuditLogsResponse> => {
      const params = new URLSearchParams();
      Object.entries({
        resourceType: 'note',
        resourceId: noteId,
        includeBlocks: 'true',
        ...filters,
        page: pageParam,
        limit: PAGE_SIZE,
      }).forEach(([key, value]) => {
        if (value === undefined || value === null || value === '') return;
        params.set(key, String(value));
      });

      return apiClient.get<AuditLogsResponse>(
        `/audit-logs?${params.toString()}`,
        { token },
      );
    },
    getNextPageParam: (lastPage) =>
      lastPage.meta.page < lastPage.meta.totalPages
        ? lastPage.meta.page + 1
        : undefined,
    enabled: enabled && Boolean(token) && Boolean(noteId),
    staleTime: 1000 * 60 * 2,
  });
}

/**
 * Resolves a specific history entry by logId (cache-first from useNoteLogs, falling back to GET /audit-logs).
 * Also supports legacy numeric version deep links as a fallback.
 */
export function useNoteLogEntry(
  noteId: string,
  logIdOrVersion: string,
  enabled = true,
) {
  const { token } = useAuthStore();
  const queryClient = useQueryClient();

  const findInCache = (): AuditLog | undefined => {
    const cachedLists = queryClient.getQueriesData<InfiniteData<AuditLogsResponse>>({
      queryKey: [...NOTE_HISTORY_QUERY_KEYS.all, noteId],
    });
    const numericVersion = /^\d+$/.test(logIdOrVersion)
      ? parseInt(logIdOrVersion, 10)
      : null;

    for (const [, data] of cachedLists) {
      if (!data?.pages) continue;
      for (const page of data.pages) {
        const hit = page.data.find(
          (log) =>
            log.id === logIdOrVersion ||
            (numericVersion !== null &&
              log.resourceType === 'note' &&
              (log.metadata?.version as number | undefined) === numericVersion),
        );
        if (hit) return hit;
      }
    }
    return undefined;
  };

  return useQuery({
    queryKey: NOTE_HISTORY_QUERY_KEYS.entry(noteId, logIdOrVersion),
    initialData: findInCache,
    queryFn: async (): Promise<AuditLog | null> => {
      const cached = findInCache();
      if (cached) return cached;

      const params = new URLSearchParams({
        resourceType: 'note',
        resourceId: noteId,
        includeBlocks: 'true',
        limit: '100',
      });

      const response = await apiClient.get<AuditLogsResponse>(
        `/audit-logs?${params.toString()}`,
        { token },
      );

      const numericVersion = /^\d+$/.test(logIdOrVersion)
        ? parseInt(logIdOrVersion, 10)
        : null;

      return (
        response.data.find(
          (log) =>
            log.id === logIdOrVersion ||
            (numericVersion !== null &&
              log.resourceType === 'note' &&
              (log.metadata?.version as number | undefined) === numericVersion),
        ) ?? null
      );
    },
    enabled: enabled && Boolean(token) && Boolean(noteId) && Boolean(logIdOrVersion),
    staleTime: 1000 * 60 * 5,
  });
}

/**
 * Formats action label for display
 */
export function formatActionLabel(action: string): string {
  const actionMap: Record<string, string> = {
    'sync.note.created': 'Created',
    'sync.note.updated': 'Updated',
    'sync.note.deleted': 'Deleted',
    'sync.note.restored': 'Restored',
    'web.note.created': 'Created',
    'web.note.updated': 'Updated',
    'web.note.deleted': 'Deleted',
    'web.note.restored': 'Restored',
    'agent.note.created': 'Created',
    'agent.note.updated': 'Updated',
    'agent.note.deleted': 'Deleted',
    'mcp.note.created': 'Created',
    'mcp.note.updated': 'Updated',
    'mcp.note.deleted': 'Deleted',
    'sync.note_block.created': 'Block added',
    'sync.note_block.updated': 'Block updated',
    'sync.note_block.deleted': 'Block deleted',
    'web.note_block.created': 'Block added',
    'web.note_block.updated': 'Block updated',
    'web.note_block.deleted': 'Block deleted',
    'agent.note_block.created': 'Block added',
    'agent.note_block.updated': 'Block updated',
    'agent.note_block.deleted': 'Block deleted',
    'mcp.note_block.created': 'Block added',
    'mcp.note_block.updated': 'Block updated',
    'mcp.note_block.deleted': 'Block deleted',
  };
  return actionMap[action] ?? action.split('.').pop() ?? action;
}

/**
 * Gets source from action string
 */
export function getSourceFromAction(action: string): 'sync' | 'web' | 'agent' | 'mcp' | 'unknown' {
  if (action.startsWith('sync.')) return 'sync';
  if (action.startsWith('web.')) return 'web';
  if (action.startsWith('agent.')) return 'agent';
  if (action.startsWith('mcp.')) return 'mcp';
  return 'unknown';
}

/**
 * Gets severity color for action
 */
export function getActionSeverityColor(
  action: string,
): AuditSeverity {
  const lower = action.toLowerCase();
  if (lower.includes('created') || lower.includes('restored')) return 'INFO';
  if (lower.includes('updated')) return 'INFO';
  if (lower.includes('deleted')) return 'ERROR';
  return 'INFO';
}

/**
 * Gets source badge color
 */
export function getSourceColor(source: string): string {
  const colors: Record<string, string> = {
    sync: '#20c659',
    web: '#3b82f6',
    agent: '#8b5cf6',
    mcp: '#f59e0b',
  };
  return colors[source] ?? '#6b7280';
}

/**
 * Gets source label for display
 */
export function getSourceLabel(source: string): string {
  const labels: Record<string, string> = {
    sync: 'Sync',
    web: 'Web',
    agent: 'Agent',
    mcp: 'MCP',
  };
  return labels[source] ?? source;
}