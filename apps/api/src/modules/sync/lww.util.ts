import type { SyncActionType, SyncRejectionCode } from '@repo/types/sync';

export interface LwwRejection {
  code: SyncRejectionCode;
  reason: string;
  retryable: boolean;
}

export type LwwUpsertResult<K extends string = never> = {
  applied: boolean;
  rejected?: LwwRejection;
} & Record<K, string>;

export interface LwwGuardResult {
  clientUpdatedAt: Date;
  skip: boolean;
}

/**
 * Validates and clamps client timestamps (`<= now`) and determines whether an
 * incoming mutation is stale or a duplicate retry (`clientUpdatedAt <= existing.updatedAt`).
 * Same-millisecond deletes on non-deleted rows are permitted so tombstones are never dropped.
 */
export function evaluateLww(
  rawClientUpdatedAt: string,
  action: SyncActionType,
  existing?: { updatedAt: Date; deletedAt?: Date | null } | null,
): LwwGuardResult {
  const now = new Date();
  const parsed = new Date(rawClientUpdatedAt);
  const clientUpdatedAt =
    Number.isNaN(parsed.getTime()) || parsed > now ? now : parsed;

  if (!existing) {
    return { clientUpdatedAt, skip: false };
  }

  const isOlder = clientUpdatedAt < existing.updatedAt;
  const isSameMsDuplicate =
    clientUpdatedAt.getTime() === existing.updatedAt.getTime() &&
    !(action === 'delete' && !existing.deletedAt);

  return { clientUpdatedAt, skip: isOlder || isSameMsDuplicate };
}
