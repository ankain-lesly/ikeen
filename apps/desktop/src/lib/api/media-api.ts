import type { UserMediaResponse } from "@repo/types";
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

export async function fetchUserMediaPage(page = 1): Promise<UserMediaResponse> {
  const token = getAuthToken();
  if (!token) {
    throw new Error("Sign in to view your Library");
  }

  const res = await fetch(resolveApiEndpoint(`/media/user?page=${page}`), {
    method: "GET",
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: "application/json",
    },
  });

  if (!res.ok) {
    throw new Error(`Failed to fetch Library (${res.status})`);
  }

  return (await res.json()) as UserMediaResponse;
}

export async function uploadLibraryFile(file: File): Promise<string> {
  const token = getAuthToken();
  if (!token) {
    throw new Error("Sign in to upload files to your Library");
  }

  const form = new FormData();
  form.append("file", file);
  form.append("folder", "library");

  const res = await fetch(resolveApiEndpoint("/media/upload"), {
    method: "POST",
    headers: { Authorization: `Bearer ${token}` },
    body: form,
  });

  if (!res.ok) {
    throw new Error(`Upload failed (${res.status})`);
  }

  const json = (await res.json()) as { data?: { url?: string } };
  if (!json?.data?.url) {
    throw new Error("Missing uploaded URL in response");
  }
  return json.data.url;
}
