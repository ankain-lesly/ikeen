import type {
  LibraryMediaKind,
  MediaFolderFilter,
  UserMediaResponse,
} from "@repo/types";
import { syncApi } from "@/lib/sync/sync-api";
import { useAuthStore } from "@/stores/use-auth-store";

function getAuthToken(): string | null {
  return (
    useAuthStore.getState().token ||
    (typeof window !== "undefined"
      ? localStorage.getItem("ikeen_auth_token")
      : null)
  );
}

function resolveApiEndpoint(path: string): string {
  const base = syncApi.getBaseUrl().replace(/\/+$/, "");
  return base.endsWith("/api/v1") ? `${base}${path}` : `${base}/api/v1${path}`;
}

export async function fetchUserMediaPage(options?: {
  page?: number;
  folder?: MediaFolderFilter;
  type?: LibraryMediaKind;
}): Promise<UserMediaResponse> {
  const token = getAuthToken();
  if (!token) {
    throw new Error("Sign in to view generated assets");
  }

  const search = new URLSearchParams({ page: String(options?.page ?? 1) });
  if (options?.folder) search.set("folder", options.folder);
  if (options?.type) search.set("type", options.type);

  const res = await fetch(
    resolveApiEndpoint(`/media/user?${search.toString()}`),
    {
      method: "GET",
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: "application/json",
      },
    },
  );

  if (!res.ok) {
    throw new Error(`Failed to fetch Library (${res.status})`);
  }

  return (await res.json()) as UserMediaResponse;
}
