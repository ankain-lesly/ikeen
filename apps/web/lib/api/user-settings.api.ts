import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { UserSettings, UserSettingsRecord } from "@repo/types";
import { apiClient } from "./api-client";

export const userSettingsKeys = {
  all: ["user-settings"] as const,
};

export function useUserSettings(enabled = true) {
  return useQuery({
    queryKey: userSettingsKeys.all,
    queryFn: async (): Promise<UserSettingsRecord> => {
      const { data } = await apiClient.get<UserSettingsRecord>(
        "/api/v1/users/me/settings",
      );
      return data;
    },
    enabled,
    staleTime: 60_000,
  });
}

export function useUpdateUserSettings() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (patch: UserSettings): Promise<UserSettingsRecord> => {
      const { data } = await apiClient.patch<UserSettingsRecord>(
        "/api/v1/users/me/settings",
        {
          background: patch.background,
          updatedAt: new Date().toISOString(),
        },
      );
      return data;
    },
    onSuccess: (updated) => {
      queryClient.setQueryData(userSettingsKeys.all, updated);
    },
  });
}
