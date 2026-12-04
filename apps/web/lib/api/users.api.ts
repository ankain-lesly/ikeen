import type {
  UserActivityItem,
  UserCounts,
  UserDetail,
  UserRole,
  UserStatus,
  UserSummary,
  UsersFilters,
  UsersListResponse,
  UsersStats,
} from "@repo/types/users";
import { apiClient } from "./api-client";

export type {
  UserActivityItem,
  UserCounts,
  UserDetail,
  UserRole,
  UserStatus,
  UserSummary,
  UsersFilters,
  UsersListResponse,
  UsersStats,
};

export async function fetchUsersApi(
  filters: UsersFilters = {},
): Promise<UsersListResponse> {
  const params = new URLSearchParams();
  Object.entries(filters).forEach(([key, value]) => {
    if (value === undefined || value === null || value === "") return;
    params.set(key, String(value));
  });

  const query = params.toString();
  const response = await apiClient.get<UsersListResponse>(
    query ? `/api/v1/admin/users?${query}` : "/api/v1/admin/users",
  );
  return response.data;
}

export async function fetchUserDetailApi(userId: string): Promise<UserDetail> {
  const response = await apiClient.get<UserDetail>(
    `/api/v1/admin/users/${encodeURIComponent(userId)}`,
  );
  return response.data;
}
