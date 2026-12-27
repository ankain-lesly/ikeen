import { useMemo } from 'react';
import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { and, desc, eq, isNull } from 'drizzle-orm';
import { useLiveQuery } from 'drizzle-orm/expo-sqlite';
import {
  mapNoteBlockMediaRowsToUserMedia,
  type LibraryMediaKind,
  type MediaFolderFilter,
  type UserMediaItem,
  type UserMediaResponse,
  type UserMediaSummaryResponse,
} from '@repo/types';
import { db } from '@/db/client';
import { noteBlocks, notes } from '@/db/schema';
import { env } from '@/lib/env';
import { useAuthStore } from '@/lib/auth/auth-store';
import { ownerCondition } from './owner';

export const userMediaKeys = {
  all: ['user-media'] as const,
  filtered: (folder?: MediaFolderFilter, type?: LibraryMediaKind) =>
    ['user-media', folder ?? 'all', type ?? 'all'] as const,
  summary: (folder?: MediaFolderFilter) =>
    ['user-media', 'summary', folder ?? 'all'] as const,
};

/**
 * Offline-first local SQLite query returning every media item attached to active notes,
 * enriched with `noteId` and `noteTitle` for direct note navigation.
 */
export function useLiveLocalNoteMedia() {
  const userId = useAuthStore((s) => s.user?.id ?? null);

  const { data: rows } = useLiveQuery(
    db
      .select({
        blockId: noteBlocks.id,
        content: noteBlocks.content,
        blockCreatedAt: noteBlocks.createdAt,
        noteId: notes.id,
        noteTitle: notes.title,
      })
      .from(noteBlocks)
      .innerJoin(notes, eq(noteBlocks.noteId, notes.id))
      .where(
        and(
          eq(noteBlocks.type, 'media'),
          isNull(notes.deletedAt),
          ownerCondition(notes.userId, userId),
        ),
      )
      .orderBy(desc(noteBlocks.createdAt)),
    [userId],
  );

  const items = useMemo<UserMediaItem[]>(
    () =>
      rows
        ? mapNoteBlockMediaRowsToUserMedia(rows, { preferLocalUri: true })
        : [],
    [rows],
  );

  return {
    data: items,
    isLoading: rows === undefined,
  };
}

async function fetchUserMediaPage(
  page: number,
  folder?: MediaFolderFilter,
  type?: LibraryMediaKind,
): Promise<UserMediaResponse> {
  const token = useAuthStore.getState().token;
  if (!token) {
    throw new Error('Sign in to view generated media');
  }

  const baseUrl = env.API_URL.replace(/\/+$/, '');
  const search = new URLSearchParams({ page: String(page) });
  if (folder) search.set('folder', folder);
  if (type) search.set('type', type);

  const res = await fetch(`${baseUrl}/media/user?${search.toString()}`, {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: 'application/json',
    },
  });

  if (!res.ok) {
    throw new Error(`Failed to load library (${res.status})`);
  }

  return (await res.json()) as UserMediaResponse;
}

export function useInfiniteUserMedia(options?: {
  folder?: MediaFolderFilter;
  type?: LibraryMediaKind;
  enabled?: boolean;
}) {
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const folder = options?.folder;
  const type = options?.type;
  const enabled = (options?.enabled ?? true) && isAuthenticated;

  return useInfiniteQuery({
    queryKey: userMediaKeys.filtered(folder, type),
    queryFn: ({ pageParam }) => fetchUserMediaPage(pageParam, folder, type),
    initialPageParam: 1,
    getNextPageParam: (lastPage) => {
      if (!lastPage.meta) return undefined;
      return lastPage.meta.currentPage < lastPage.meta.lastPage
        ? lastPage.meta.currentPage + 1
        : undefined;
    },
    enabled,
    staleTime: 30_000,
  });
}

async function fetchUserMediaSummary(
  folder?: MediaFolderFilter,
): Promise<UserMediaSummaryResponse> {
  const token = useAuthStore.getState().token;
  if (!token) {
    throw new Error('Sign in to view media summary');
  }

  const baseUrl = env.API_URL.replace(/\/+$/, '');
  const qs = folder ? `?folder=${encodeURIComponent(folder)}` : '';
  const res = await fetch(`${baseUrl}/media/user/summary${qs}`, {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: 'application/json',
    },
  });

  if (!res.ok) {
    throw new Error(`Failed to load library summary (${res.status})`);
  }

  return (await res.json()) as UserMediaSummaryResponse;
}

export function useUserMediaSummary(options?: {
  folder?: MediaFolderFilter;
  enabled?: boolean;
}) {
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const folder = options?.folder;
  const enabled = (options?.enabled ?? true) && isAuthenticated;

  return useQuery({
    queryKey: userMediaKeys.summary(folder),
    queryFn: () => fetchUserMediaSummary(folder),
    enabled,
    staleTime: 30_000,
  });
}
