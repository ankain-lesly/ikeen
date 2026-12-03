export type AuditSeverity = 'INFO' | 'WARN' | 'ERROR' | 'CRITICAL';

export type AuditSource = 'web' | 'sync' | 'agent' | 'mcp';

export type AuditResourceType =
  | 'note'
  | 'note_block'
  | 'reminder'
  | 'folder'
  | 'memory'
  | 'share'
  | 'api_key'
  | 'audit_log';

export interface AuditChange {
  old: unknown;
  new: unknown;
}

export interface AuditApiKeyMetadata {
  id: string;
  name: string;
  keyPrefix: string;
}

export interface AuditLog {
  id: string;
  action: string;
  severity: AuditSeverity;
  isSystem: boolean;
  resourceType?: string | null;
  resourceId?: string | null;
  metadata?:
    | (Record<string, unknown> & {
        source?: AuditSource;
        apiKey?: AuditApiKeyMetadata;
      })
    | null;
  changes?: Record<string, AuditChange> | null;
  details?: string | null;
  ipAddress?: string | null;
  userAgent?: string | null;
  requestPath?: string | null;
  requestMethod?: string | null;
  success: boolean;
  errorMessage?: string | null;
  createdAt: string;
  user?: {
    id: string;
    username?: string | null;
    email?: string | null;
    firstName?: string | null;
    lastName?: string | null;
  } | null;
}

export interface AuditLogsMeta {
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface AuditLogsResponse {
  data: AuditLog[];
  meta: AuditLogsMeta;
}

export interface AuditLogFilters {
  page?: number;
  limit?: number;
  action?: string;
  severity?: AuditSeverity;
  resourceType?: string;
  resourceId?: string;
  includeBlocks?: boolean;
  source?: AuditSource;
  userId?: string;
  search?: string;
  from?: string;
  to?: string;
}

export interface AuditPruneResponse {
  deletedCount: number;
  cutoff: string;
  olderThanDays: number;
}
