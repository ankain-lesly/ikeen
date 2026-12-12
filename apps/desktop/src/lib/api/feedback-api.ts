import type { CreateFeedbackInput, FeedbackItem } from "@repo/types";
import { getVersion } from "@tauri-apps/api/app";
import { syncApi } from "@/lib/sync/sync-api";

export type DesktopFeedbackInput = Omit<
  CreateFeedbackInput,
  "platform" | "appVersion"
>;

async function resolveDesktopVersion(): Promise<string | undefined> {
  try {
    return await getVersion();
  } catch {
    return undefined;
  }
}

export async function submitFeedback(
  input: DesktopFeedbackInput,
): Promise<FeedbackItem> {
  const baseUrl = syncApi.getBaseUrl().replace(/\/+$/, "");
  const token = syncApi.getToken();
  const appVersion = await resolveDesktopVersion();

  const trimmedMessage = input.message?.trim();
  const trimmedEmail = input.contactEmail?.trim();

  const payload: CreateFeedbackInput = {
    rating: input.rating,
    category: input.category?.trim() || "other",
    tags: input.tags && input.tags.length > 0 ? input.tags : undefined,
    message: trimmedMessage || undefined,
    contactEmail: trimmedEmail || undefined,
    platform: "desktop",
    appVersion,
  };

  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const res = await fetch(`${baseUrl}/feedback`, {
    method: "POST",
    headers,
    body: JSON.stringify(payload),
  });

  if (!res.ok) {
    const errorText = await res.text().catch(() => res.statusText);
    throw new Error(errorText || `Feedback submission failed (${res.status})`);
  }

  return (await res.json()) as FeedbackItem;
}
