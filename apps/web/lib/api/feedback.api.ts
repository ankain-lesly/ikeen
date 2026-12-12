import { z } from "zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type {
  CreateFeedbackInput,
  FeedbackAdminListResponse,
  FeedbackItem,
  FeedbackPlatform,
  FeedbackStatus,
} from "@repo/types";
import { apiClient } from "./api-client";

export interface AdminFeedbackFilters {
  status?: FeedbackStatus;
  category?: string;
  platform?: FeedbackPlatform;
  rating?: number;
  search?: string;
  limit?: number;
  offset?: number;
}

export const feedbackPlatformSchema = z.enum(["web", "mobile", "desktop"]);
export const feedbackStatusSchema = z.enum(["open", "resolved"]);

export const feedbackUserSummarySchema = z.object({
  id: z.string(),
  email: z.string(),
  firstName: z.string(),
  lastName: z.string(),
  username: z.string(),
});

export const feedbackItemSchema: z.ZodType<FeedbackItem> = z.object({
  id: z.string(),
  userId: z.string().nullable(),
  rating: z.number().int().min(1).max(5),
  category: z.string(),
  tags: z.array(z.string()),
  message: z.string().nullable(),
  contactEmail: z.string().nullable(),
  platform: feedbackPlatformSchema,
  appVersion: z.string().nullable(),
  pagePath: z.string().nullable(),
  status: feedbackStatusSchema,
  createdAt: z.string(),
  updatedAt: z.string(),
  user: feedbackUserSummarySchema.nullable().optional(),
});

export const feedbackAdminListResponseSchema: z.ZodType<FeedbackAdminListResponse> =
  z.object({
    items: z.array(feedbackItemSchema),
    total: z.number().int().min(0),
  });

export const deleteFeedbackResponseSchema = z.object({
  deleted: z.boolean(),
  id: z.string(),
});

export const feedbackKeys = {
  all: ["feedback"] as const,
  adminLists: () => [...feedbackKeys.all, "admin", "list"] as const,
  adminList: (filters: AdminFeedbackFilters) =>
    [...feedbackKeys.adminLists(), filters] as const,
};

export function useSubmitFeedback() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (input: CreateFeedbackInput): Promise<FeedbackItem> => {
      const { data } = await apiClient.post("/api/v1/feedback", input);
      return feedbackItemSchema.parse(data);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: feedbackKeys.adminLists() });
    },
  });
}

export function useAdminFeedback(
  filters: AdminFeedbackFilters = {},
  enabled = true,
) {
  return useQuery({
    queryKey: feedbackKeys.adminList(filters),
    queryFn: async (): Promise<FeedbackAdminListResponse> => {
      const params = new URLSearchParams();
      Object.entries(filters).forEach(([key, value]) => {
        if (value === undefined || value === null || value === "") return;
        params.set(key, String(value));
      });
      const query = params.toString();
      const url = query
        ? `/api/v1/admin/feedback?${query}`
        : "/api/v1/admin/feedback";
      const { data } = await apiClient.get(url);
      return feedbackAdminListResponseSchema.parse(data);
    },
    enabled,
    placeholderData: (prev) => prev,
  });
}

export function useUpdateFeedbackStatus() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({
      id,
      status,
    }: {
      id: string;
      status: FeedbackStatus;
    }): Promise<FeedbackItem> => {
      const { data } = await apiClient.patch(
        `/api/v1/admin/feedback/${encodeURIComponent(id)}`,
        { status },
      );
      return feedbackItemSchema.parse(data);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: feedbackKeys.adminLists() });
    },
  });
}

export function useDeleteFeedback() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (id: string): Promise<{ deleted: boolean; id: string }> => {
      const { data } = await apiClient.delete(
        `/api/v1/admin/feedback/${encodeURIComponent(id)}`,
      );
      return deleteFeedbackResponseSchema.parse(data);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: feedbackKeys.adminLists() });
    },
  });
}
