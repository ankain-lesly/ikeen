import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { ScheduledJobDTO } from "@repo/types";
import { useAuthStore } from "@/lib/auth/auth-store";
import { jobsApi } from "@/lib/api/jobs.api";

export const SCHEDULED_JOBS_KEY = ["scheduled-jobs"] as const;

export function useScheduledJobs() {
  const token = useAuthStore((s) => s.token);
  return useQuery<ScheduledJobDTO[]>({
    queryKey: SCHEDULED_JOBS_KEY,
    queryFn: () => jobsApi.list(token!),
    enabled: Boolean(token),
  });
}

export function useRunScheduledJobNow() {
  const token = useAuthStore((s) => s.token);
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (id: string) => jobsApi.runNow(token!, id),
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: SCHEDULED_JOBS_KEY }),
  });
}
