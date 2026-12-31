import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type {
  ScheduledJobDTO,
  ScheduledJobRunDetailResponse,
  ScheduledJobRunsResponse,
} from "@repo/types";
import { useAuthStore } from "@/lib/auth/auth-store";
import { jobsApi, type ScheduledRunFilterStatus } from "@/lib/api/jobs.api";

export const SCHEDULED_JOBS_KEY = ["scheduled-jobs"] as const;
export const SCHEDULED_RUNS_KEY = ["scheduled-runs"] as const;

export function useScheduledJobs() {
  const token = useAuthStore((s) => s.token);
  return useQuery<ScheduledJobDTO[]>({
    queryKey: SCHEDULED_JOBS_KEY,
    queryFn: () => jobsApi.list(token!),
    enabled: Boolean(token),
  });
}

export function useScheduledRuns(params?: {
  jobId?: string;
  status?: ScheduledRunFilterStatus;
  limit?: number;
}) {
  const token = useAuthStore((s) => s.token);
  const jobId = params?.jobId ?? "all";
  const status = params?.status ?? "all";
  const limit = params?.limit ?? 30;
  return useQuery<ScheduledJobRunsResponse>({
    queryKey: [...SCHEDULED_RUNS_KEY, jobId, status, limit],
    queryFn: () => jobsApi.listRuns(token!, { jobId: params?.jobId, status, limit }),
    enabled: Boolean(token),
  });
}

export function useScheduledRun(runId: string | undefined) {
  const token = useAuthStore((s) => s.token);
  return useQuery<ScheduledJobRunDetailResponse>({
    queryKey: [...SCHEDULED_RUNS_KEY, "detail", runId],
    queryFn: () => jobsApi.getRun(token!, runId!),
    enabled: Boolean(token && runId),
  });
}

export function useMarkScheduledRunRead() {
  const token = useAuthStore((s) => s.token);
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (runId: string) => jobsApi.markRunRead(token!, runId),
    onSuccess: (_res, runId) => {
      queryClient.setQueriesData<ScheduledJobRunsResponse>(
        { queryKey: SCHEDULED_RUNS_KEY },
        (prev) => {
          if (!prev) return prev;
          let decremented = false;
          const runs = prev.runs.map((r) => {
            if (r.id === runId && !r.isRead) {
              decremented = true;
              return { ...r, isRead: true, readAt: new Date().toISOString() };
            }
            return r;
          });
          return {
            runs,
            unreadCount: decremented
              ? Math.max(0, prev.unreadCount - 1)
              : prev.unreadCount,
          };
        },
      );
      queryClient.invalidateQueries({ queryKey: SCHEDULED_RUNS_KEY });
    },
  });
}

export function useMarkAllScheduledRunsRead() {
  const token = useAuthStore((s) => s.token);
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: () => jobsApi.markAllRunsRead(token!),
    onSuccess: () => {
      queryClient.setQueriesData<ScheduledJobRunsResponse>(
        { queryKey: SCHEDULED_RUNS_KEY },
        (prev) =>
          prev
            ? {
                runs: prev.runs.map((r) => ({ ...r, isRead: true })),
                unreadCount: 0,
              }
            : prev,
      );
      queryClient.invalidateQueries({ queryKey: SCHEDULED_RUNS_KEY });
    },
  });
}

export function useRunScheduledJobNow() {
  const token = useAuthStore((s) => s.token);
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (id: string) => jobsApi.runNow(token!, id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: SCHEDULED_JOBS_KEY });
      queryClient.invalidateQueries({ queryKey: SCHEDULED_RUNS_KEY });
    },
  });
}
