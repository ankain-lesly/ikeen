import {
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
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
  const limit = params?.limit ?? 20;
  return useQuery<ScheduledJobRunsResponse>({
    queryKey: [...SCHEDULED_RUNS_KEY, "list", jobId, status, limit],
    queryFn: () => jobsApi.listRuns(token!, { jobId: params?.jobId, status, limit }),
    enabled: Boolean(token),
  });
}

export function useInfiniteScheduledRuns(params?: {
  jobId?: string;
  status?: ScheduledRunFilterStatus;
  q?: string;
  pageSize?: number;
}) {
  const token = useAuthStore((s) => s.token);
  const jobId = params?.jobId ?? "all";
  const status = params?.status ?? "all";
  const q = params?.q?.trim() ?? "";
  const pageSize = params?.pageSize ?? 20;

  return useInfiniteQuery<ScheduledJobRunsResponse>({
    queryKey: [...SCHEDULED_RUNS_KEY, "infinite", jobId, status, q, pageSize],
    initialPageParam: 0,
    queryFn: ({ pageParam }) =>
      jobsApi.listRuns(token!, {
        jobId: params?.jobId,
        status,
        q: q || undefined,
        limit: pageSize,
        offset: typeof pageParam === "number" ? pageParam : 0,
      }),
    getNextPageParam: (lastPage) =>
      lastPage.hasMore ? (lastPage.nextOffset ?? undefined) : undefined,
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
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: SCHEDULED_RUNS_KEY });
      queryClient.invalidateQueries({ queryKey: SCHEDULED_JOBS_KEY });
    },
  });
}

export function useMarkAllScheduledRunsRead() {
  const token = useAuthStore((s) => s.token);
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: () => jobsApi.markAllRunsRead(token!),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: SCHEDULED_RUNS_KEY });
      queryClient.invalidateQueries({ queryKey: SCHEDULED_JOBS_KEY });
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
