import type { ScheduledJobDTO } from "@repo/types";
import { request } from "./api-client";

export const jobsApi = {
  async list(token: string): Promise<ScheduledJobDTO[]> {
    const res = await request<{ jobs: ScheduledJobDTO[] }>("/jobs/scheduled", {
      token,
    });
    return res.jobs ?? [];
  },

  async runNow(
    token: string,
    id: string,
  ): Promise<{ ok: true; preview: string }> {
    return request<{ ok: true; preview: string }>(
      `/jobs/scheduled/${encodeURIComponent(id)}/run-now`,
      { method: "POST", token },
    );
  },
};
