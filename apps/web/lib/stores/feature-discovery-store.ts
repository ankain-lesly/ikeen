import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { NewFeatureId } from "@repo/types";

interface FeatureDiscoveryState {
  seen: Partial<Record<NewFeatureId, true>>;
  markSeen: (id: NewFeatureId) => void;
}

export const useFeatureDiscoveryStore = create<FeatureDiscoveryState>()(
  persist(
    (set, get) => ({
      seen: {},
      markSeen: (id: NewFeatureId) => {
        if (get().seen[id]) return;
        set((state) => ({ seen: { ...state.seen, [id]: true } }));
      },
    }),
    {
      name: "ikeen-seen-features",
    },
  ),
);

export function markFeatureSeen(id: NewFeatureId): void {
  useFeatureDiscoveryStore.getState().markSeen(id);
}
