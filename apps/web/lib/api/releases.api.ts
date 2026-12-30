import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type {
  AdminAppReleasesResponse,
  AppReleasePlatformConfig,
  AppStorePlatform,
  UpdateAppReleaseConfigInput,
} from "@repo/types";
import { apiClient } from "./api-client";

export const appReleasesKeys = {
  all: ["admin-app-releases"] as const,
};

export function useAdminAppReleases(enabled = true) {
  return useQuery({
    queryKey: appReleasesKeys.all,
    enabled,
    queryFn: async (): Promise<AdminAppReleasesResponse> => {
      const { data } = await apiClient.get<AdminAppReleasesResponse>(
        "/api/v1/sync/admin/app-releases",
      );
      return data;
    },
  });
}

export function useUpdateAppReleaseConfig() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({
      platform,
      payload,
    }: {
      platform: AppStorePlatform;
      payload: UpdateAppReleaseConfigInput;
    }): Promise<AppReleasePlatformConfig> => {
      const { data } = await apiClient.patch<AppReleasePlatformConfig>(
        `/api/v1/sync/admin/app-releases/${platform}`,
        payload,
      );
      return data;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: appReleasesKeys.all });
    },
  });
}
