import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import AsyncStorage from '@react-native-async-storage/async-storage';
import type { NewFeatureId } from '@repo/types';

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
      name: 'ikeen-seen-features',
      storage: createJSONStorage(() => AsyncStorage),
    },
  ),
);

export function useIsFeatureNew(id: NewFeatureId): boolean {
  return useFeatureDiscoveryStore((s) => !s.seen[id]);
}

export function markFeatureSeen(id: NewFeatureId): void {
  useFeatureDiscoveryStore.getState().markSeen(id);
}
