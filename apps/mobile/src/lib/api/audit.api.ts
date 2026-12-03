import { useInfiniteQuery } from '@tanstack/react-query';
import type {
  AuditApiKeyMetadata,
  AuditChange,
  AuditLog,
  AuditLogFilters,
  AuditLogsMeta,
  AuditLogsResponse,
  AuditPruneResponse,
  AuditResourceType,
  AuditSeverity,
  AuditSource,
} from '@repo/types/audit';
import { apiClient } from './api-client';
import { useAuthStore } from '@/lib/auth/auth-store';

export type {
  AuditApiKeyMetadata,
  AuditChange,
  AuditLog,
  AuditLogFilters,
  AuditLogsMeta,
  AuditLogsResponse,
  AuditPruneResponse,
  AuditResourceType,
  AuditSeverity,
  AuditSource,
};
export type ApiKeyMetadata = AuditApiKeyMetadata;

const SEVERITY_COLORS: Record<AuditSeverity, string> = {
  INFO: "#3b82f6",
  WARN: "#f59e0b",
  ERROR: "#ef4444",
  CRITICAL: "#991b1b",
};

const SEVERITY_LABELS: Record<AuditSeverity, string> = {
  INFO: "Info",
  WARN: "Warning",
  ERROR: "Error",
  CRITICAL: "Critical",
};

export const SOURCE_OPTIONS: { value: AuditSource | ""; label: string }[] = [
  { value: "", label: "All Sources" },
  { value: "web", label: "Web" },
  { value: "sync", label: "Sync" },
  { value: "agent", label: "Agent" },
  { value: "mcp", label: "MCP" },
];

const RESOURCE_TYPES: { value: AuditResourceType | ""; label: string }[] = [
  { value: "", label: "All Resources" },
  { value: "note", label: "Note" },
  { value: "note_block", label: "Block" },
  { value: "folder", label: "Folder" },
  { value: "reminder", label: "Reminder" },
  { value: "memory", label: "Memory" },
  { value: "share", label: "Share" },
  { value: "api_key", label: "API Key" },
];

export const PAGE_SIZE = 50;

export const AUDIT_QUERY_KEYS = {
  all: ['audit-logs'] as const,
  list: (filters: Omit<AuditLogFilters, 'page'>) =>
    [...AUDIT_QUERY_KEYS.all, filters] as const,
};

export function useAuditLogsQuery(
  filters: Omit<AuditLogFilters, 'page'> = {},
  enabled = true,
) {
  const { token, user } = useAuthStore();

  return useInfiniteQuery({
    queryKey: AUDIT_QUERY_KEYS.list(filters),
    initialPageParam: 1,
    queryFn: async ({ pageParam }): Promise<AuditLogsResponse> => {
      const params = new URLSearchParams();
      Object.entries({ ...filters, page: pageParam, limit: PAGE_SIZE }).forEach(
        ([key, value]) => {
          if (value === undefined || value === null || value === '') return;
          params.set(key, String(value));
        },
      );

      return apiClient.get<AuditLogsResponse>(
        `/audit-logs?${params.toString()}`,
        { token },
      );
    },
    getNextPageParam: (lastPage) =>
      lastPage.meta.page < lastPage.meta.totalPages
        ? lastPage.meta.page + 1
        : undefined,
    enabled: enabled && Boolean(token) && user?.type === 'admin',
    staleTime: 1000 * 60 * 2,
  });
}

export { SEVERITY_COLORS, SEVERITY_LABELS, RESOURCE_TYPES };