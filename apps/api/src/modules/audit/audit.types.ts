import type { Request } from 'express';
import { stripUndefined } from '../../common/utils/object.util.js';

export type AuditSeverity = 'INFO' | 'WARN' | 'ERROR' | 'CRITICAL';

export type MutationSource = 'web' | 'sync' | 'agent' | 'mcp';

export type EntityAuditResourceType =
  | 'note'
  | 'note_block'
  | 'reminder'
  | 'folder'
  | 'memory';

export interface MutationContext {
  source: MutationSource;
  isSystem?: boolean;
  severity?: AuditSeverity;
  details?: string;
  deviceId?: string;
  mutationId?: string;
  conversationId?: string;
  clientId?: string;
  apiKey?: string | { id: string; name: string; keyPrefix: string };
  req?: Request;
}

export interface EntityAuditEventPayload {
  userId: string;
  ctx: MutationContext;
  action: string;
  resourceType: EntityAuditResourceType;
  resourceId: string;
  severity?: AuditSeverity;
  details?: string;
  metadata?: Record<string, unknown>;
}

export interface EntityAuditMutationPayload<
  T extends Record<string, unknown> = Record<string, unknown>,
> extends EntityAuditEventPayload {
  oldState: T;
  newState: Partial<T>;
  fields: readonly (keyof T)[];
}

export interface AuditChange {
  old: unknown;
  new: unknown;
}

export interface AuditLogParams {
  action: string;
  details: string;
  severity?: AuditSeverity;
  resourceType?: string;
  resourceId?: string;
  metadata?: Record<string, unknown>;
  changes?: Record<string, AuditChange>;
  isSystem?: boolean;
  success?: boolean;
  errorMessage?: string;
  userId?: string;
  req?: Request;
}

export interface ToolContextOptions {
  conversationId?: string;
  source?: 'agent' | 'mcp';
  clientId?: string;
  apiKey?: string | { id: string; name: string; keyPrefix: string };
}

export function buildToolMutationContext(
  userId: string,
  options?: ToolContextOptions,
  overrides?: Partial<MutationContext>,
): MutationContext {
  const source = options?.source ?? 'agent';
  return {
    source,
    isSystem: true,
    conversationId: options?.conversationId ?? `${source}-${userId}`,
    ...stripUndefined({
      clientId: options?.clientId,
      apiKey: options?.apiKey,
    }),
    ...overrides,
  };
}
