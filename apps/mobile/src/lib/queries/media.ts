import { useInfiniteQuery, useQueryClient } from '@tanstack/react-query';
import * as FileSystem from 'expo-file-system/legacy';
import type { UserMediaResponse } from '@repo/types';
import { env } from '@/lib/env';
import { useAuthStore } from '@/lib/auth/auth-store';

export const userMediaKeys = {
  all: ['user-media'] as const,
};

async function fetchUserMediaPage(page: number): Promise<UserMediaResponse> {
  const token = useAuthStore.getState().token;
  if (!token) {
    throw new Error('Sign in to view your cloud library');
  }

  const baseUrl = env.API_URL.replace(/\/+$/, '');
  const res = await fetch(`${baseUrl}/media/user?page=${page}`, {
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

export function useInfiniteUserMedia() {
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);

  return useInfiniteQuery({
    queryKey: userMediaKeys.all,
    queryFn: ({ pageParam }) => fetchUserMediaPage(pageParam),
    initialPageParam: 1,
    getNextPageParam: (lastPage) => {
      if (!lastPage.meta) return undefined;
      return lastPage.meta.currentPage < lastPage.meta.lastPage
        ? lastPage.meta.currentPage + 1
        : undefined;
    },
    enabled: isAuthenticated,
    staleTime: 30_000,
  });
}

export function useUploadLibraryAsset() {
  const queryClient = useQueryClient();

  return async (localUri: string): Promise<string> => {
    const token = useAuthStore.getState().token;
    if (!token) {
      throw new Error('Sign in to upload to your library');
    }

    const uploadUrl = `${env.API_URL.replace(/\/+$/, '')}/media/upload`;
    const task = FileSystem.createUploadTask(uploadUrl, localUri, {
      httpMethod: 'POST',
      uploadType: FileSystem.FileSystemUploadType.MULTIPART,
      fieldName: 'file',
      headers: { Authorization: `Bearer ${token}` },
      parameters: { folder: 'library' },
    });

    const result = await task.uploadAsync();
    if (!result || result.status < 200 || result.status >= 300) {
      throw new Error(`Upload failed (${result?.status ?? 'network'})`);
    }

    const parsed = JSON.parse(result.body) as { data?: { url?: string } };
    const url = parsed?.data?.url;
    if (!url) throw new Error('Missing uploaded media URL');

    await queryClient.invalidateQueries({ queryKey: userMediaKeys.all });
    return url;
  };
}
