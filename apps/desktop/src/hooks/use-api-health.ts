import { useEffect, useState } from "react";
import { syncApi } from "@/lib/sync/sync-api";

export interface ApiHealthState {
  status: "checking" | "connected" | "offline";
  environment: string | null;
}

/**
 * Lightweight hook polling GET /api/v1/health on startup and window focus
 * to surface non-production backend indicators and Settings connection status.
 */
export function useApiHealth(): ApiHealthState {
  const [state, setState] = useState<ApiHealthState>({
    status: "checking",
    environment: null,
  });

  useEffect(() => {
    let active = true;

    const check = async () => {
      try {
        const baseUrl = syncApi.getBaseUrl().replace(/\/+$/, "");
        const res = await fetch(`${baseUrl}/health`, { method: "GET" });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = (await res.json()) as {
          status?: string;
          environment?: string;
        };
        if (!active) return;
        setState({
          status: data.status === "ok" ? "connected" : "offline",
          environment: data.environment ?? null,
        });
      } catch {
        if (!active) return;
        setState((prev) => ({
          status: "offline",
          environment: prev.environment,
        }));
      }
    };

    void check();
    const handleFocus = () => void check();
    window.addEventListener("focus", handleFocus);
    return () => {
      active = false;
      window.removeEventListener("focus", handleFocus);
    };
  }, []);

  return state;
}
