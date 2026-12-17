import { useCallback } from 'react';
import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import AsyncStorage from '@react-native-async-storage/async-storage';
import type { FeatureGuideContent, GuideId, NewFeatureId } from '@repo/types';
import { FEATURE_GUIDES } from './feature-guides';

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
      name: 'ikeen-seen-features-v2',
      storage: createJSONStorage(() => AsyncStorage),
    },
  ),
);

export interface FeatureSheetCallbacks {
  onPrimary?: () => void;
  onSecondary?: () => void;
}

interface FeatureSheetState {
  activeGuide: FeatureGuideContent | null;
  onPrimaryAction: (() => void) | null;
  onSecondaryAction: (() => void) | null;
  modalHostCount: number;
  registerModalHost: () => void;
  unregisterModalHost: () => void;
  present: (
    guide: FeatureGuideContent,
    options?: FeatureSheetCallbacks,
  ) => void;
  confirm: () => void;
  triggerSecondary: () => void;
  dismiss: () => void;
}

export const useFeatureSheetStore = create<FeatureSheetState>((set, get) => ({
  activeGuide: null,
  onPrimaryAction: null,
  onSecondaryAction: null,
  modalHostCount: 0,

  registerModalHost: () =>
    set((s) => ({ modalHostCount: s.modalHostCount + 1 })),
  unregisterModalHost: () =>
    set((s) => ({ modalHostCount: Math.max(0, s.modalHostCount - 1) })),

  present: (guide, options) => {
    set({
      activeGuide: guide,
      onPrimaryAction: options?.onPrimary ?? null,
      onSecondaryAction: options?.onSecondary ?? null,
    });
  },

  confirm: () => {
    const { onPrimaryAction } = get();
    set({
      activeGuide: null,
      onPrimaryAction: null,
      onSecondaryAction: null,
    });
    if (onPrimaryAction) {
      setTimeout(() => onPrimaryAction(), 150);
    }
  },

  triggerSecondary: () => {
    const { onSecondaryAction } = get();
    set({
      activeGuide: null,
      onPrimaryAction: null,
      onSecondaryAction: null,
    });
    if (onSecondaryAction) {
      setTimeout(() => onSecondaryAction(), 150);
    }
  },

  dismiss: () => {
    set({
      activeGuide: null,
      onPrimaryAction: null,
      onSecondaryAction: null,
    });
  },
}));

export function useIsFeatureNew(id: NewFeatureId): boolean {
  return useFeatureDiscoveryStore((s) => !s.seen[id]);
}

export function markFeatureSeen(id: NewFeatureId): void {
  useFeatureDiscoveryStore.getState().markSeen(id);
}

/**
 * Marks a badged feature as seen and, if it was unseen and has a registered guide
 * in FEATURE_GUIDES, overlays the Feature Guide Sheet on top.
 * Call the primary action directly in the press handler alongside this call.
 */
export function triggerFeatureGuide(featureId: NewFeatureId): void {
  const wasNew = !useFeatureDiscoveryStore.getState().seen[featureId];
  const guide = FEATURE_GUIDES[featureId];

  useFeatureDiscoveryStore.getState().markSeen(featureId);

  if (wasNew && guide) {
    // Yield briefly so navigation or an underlying picker sheet starts first, then overlay on top
    setTimeout(() => {
      useFeatureSheetStore.getState().present(guide);
    }, 180);
  }
}

/**
 * Manually presents the Feature Guide Sheet for any registered `GuideId`
 * or an ad-hoc inline `FeatureGuideContent` payload.
 */
export function presentFeatureGuide(
  guideOrId: GuideId | FeatureGuideContent,
  callbacks?: FeatureSheetCallbacks,
): void {
  const guide =
    typeof guideOrId === 'string' ? FEATURE_GUIDES[guideOrId] : guideOrId;
  if (!guide) return;
  useFeatureSheetStore.getState().present(guide, callbacks);
}

/**
 * Unified hook for feature discovery & manual Feature Guide Sheet presentation.
 */
export function useFeatureSheet() {
  const dismiss = useFeatureSheetStore((s) => s.dismiss);

  const triggerFeature = useCallback((featureId: NewFeatureId) => {
    triggerFeatureGuide(featureId);
  }, []);

  const presentGuide = useCallback(
    (
      guideOrId: GuideId | FeatureGuideContent,
      callbacks?: FeatureSheetCallbacks,
    ) => {
      presentFeatureGuide(guideOrId, callbacks);
    },
    [],
  );

  return {
    triggerFeature,
    presentGuide,
    dismiss,
  };
}

