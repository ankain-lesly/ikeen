import {
  useInfiniteQuery,
  useMutation,
  useQueryClient,
} from "@tanstack/react-query";
import type { UserMediaResponse } from "@repo/types";
import { apiClient } from "./api-client";
import {
  mediaUploadResponseSchema,
  type MediaUploadResponse,
} from "./schemas";

export const mediaKeys = {
  all: ["media"] as const,
  user: () => [...mediaKeys.all, "user"] as const,
};

export function useInfiniteUserMedia(enabled = true) {
  return useInfiniteQuery({
    queryKey: mediaKeys.user(),
    queryFn: async ({ pageParam }): Promise<UserMediaResponse> => {
      const { data } = await apiClient.get<UserMediaResponse>(
        "/api/v1/media/user",
        { params: { page: String(pageParam) } },
      );
      return data;
    },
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

export function useUploadMedia() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({
      file,
      folder,
    }: {
      file: File;
      folder?: string;
    }): Promise<MediaUploadResponse["data"]> => {
      const formData = new FormData();
      formData.append("file", file);
      if (folder) {
        formData.append("folder", folder);
      }

      const { data } = await apiClient.post("/api/v1/media/upload", formData, {
        headers: { "Content-Type": "multipart/form-data" },
      });

      const parsed = mediaUploadResponseSchema.parse(data);
      return parsed.data;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: mediaKeys.user() });
    },
  });
}
