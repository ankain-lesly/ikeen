import type {
  ScheduledJobDTO,
  ScheduledJobRunDetailResponse,
  ScheduledJobRunsResponse,
} from "@repo/types";
import { request } from "./api-client";

export type ScheduledRunFilterStatus = "all" | "unread" | "failed";

export const jobsApi = {
  async list(token: string): Promise<ScheduledJobDTO[]> {
    const res = await request<{ jobs: ScheduledJobDTO[] }>("/jobs/scheduled", {
      token,
    });
    return res.jobs ?? [];
  },

  async listRuns(
    token: string,
    params?: {
      jobId?: string;
      status?: ScheduledRunFilterStatus;
      q?: string;
      limit?: number;
      offset?: number;
    },
  ): Promise<ScheduledJobRunsResponse> {
    const qs = new URLSearchParams();
    if (params?.jobId) qs.set("jobId", params.jobId);
    if (params?.status && params.status !== "all") qs.set("status", params.status);
    if (params?.q?.trim()) qs.set("q", params.q.trim());
    if (params?.limit) qs.set("limit", String(params.limit));
    if (params?.offset && params.offset > 0) qs.set("offset", String(params.offset));
    const suffix = qs.toString() ? `?${qs.toString()}` : "";
    return request<ScheduledJobRunsResponse>(`/jobs/scheduled/runs${suffix}`, {
      token,
    });
  },

  async getRun(
    token: string,
    runId: string,
  ): Promise<ScheduledJobRunDetailResponse> {
    return request<ScheduledJobRunDetailResponse>(
      `/jobs/scheduled/runs/${encodeURIComponent(runId)}`,
      { token },
    );
  },

  async markRunRead(
    token: string,
    runId: string,
  ): Promise<{ ok: true; unreadCount: number }> {
    return request<{ ok: true; unreadCount: number }>(
      `/jobs/scheduled/runs/${encodeURIComponent(runId)}/read`,
      { method: "POST", token },
    );
  },

  async markAllRunsRead(
    token: string,
  ): Promise<{ ok: true; unreadCount: number }> {
    return request<{ ok: true; unreadCount: number }>(
      "/jobs/scheduled/runs/read-all",
      { method: "POST", token },
    );
  },

  async runNow(
    token: string,
    id: string,
  ): Promise<{ ok: true; runId?: string; preview: string }> {
    return request<{ ok: true; runId?: string; preview: string }>(
      `/jobs/scheduled/${encodeURIComponent(id)}/run-now`,
      { method: "POST", token },
    );
  },
};
