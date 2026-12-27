import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { FeatureGuideContent, GuideId, NewFeatureId, FeatureSheetCallbacks } from '@repo/types';
import { FEATURE_GUIDES } from '@repo/types';

export interface FeatureDiscoveryState {
  seen: Partial<Record<NewFeatureId, true>>;
  markSeen: (id: NewFeatureId) => void;
}

export const STORAGE_KEY = 'ikeen-seen-features-v3';

export function createFeatureDiscoveryStore(storageEngine?: any) {
  return create<FeatureDiscoveryState>()(
    persist(
      (set, get) => ({
        seen: {},
        markSeen: (id: NewFeatureId) => {
          if (get().seen[id]) return;
          set((state) => ({ seen: { ...state.seen, [id]: true } }));
        },
      }),
      {
        name: STORAGE_KEY,
        ...(storageEngine ? { storage: storageEngine } : {}),
      },
    ),
  );
}

export interface FeatureSheetState {
  activeGuide: FeatureGuideContent | null;
  onPrimaryAction: (() => void) | null;
  onSecondaryAction: (() => void) | null;
  modalHostCount: number;
  registerModalHost: () => void;
  unregisterModalHost: () => void;
  present: (guide: FeatureGuideContent, options?: FeatureSheetCallbacks) => void;
  confirm: () => void;
  triggerSecondary: () => void;
  dismiss: () => void;
}

export function createFeatureSheetStore() {
  return create<FeatureSheetState>((set, get) => ({
    activeGuide: null,
    onPrimaryAction: null,
    onSecondaryAction: null,
    modalHostCount: 0,

    registerModalHost: () => set((s) => ({ modalHostCount: s.modalHostCount + 1 })),
    unregisterModalHost: () => set((s) => ({ modalHostCount: Math.max(0, s.modalHostCount - 1) })),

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
}

/**
 * Creates the shared feature sheet hook bound to specific store instances.
 */
export function createFeatureSheetHook(
  useDiscoveryStore: ReturnType<typeof createFeatureDiscoveryStore>,
  useSheetStore: ReturnType<typeof createFeatureSheetStore>,
) {
  return function useFeatureSheet() {
    const dismiss = useSheetStore((s) => s.dismiss);

    const triggerFeature = (featureId: NewFeatureId) => {
      const wasNew = !useDiscoveryStore.getState().seen[featureId];
      const guide = FEATURE_GUIDES[featureId];

      useDiscoveryStore.getState().markSeen(featureId);

      if (wasNew && guide) {
        setTimeout(() => {
          useSheetStore.getState().present(guide);
        }, 180);
      }
    };

    const presentGuide = (guideOrId: GuideId | FeatureGuideContent, callbacks?: FeatureSheetCallbacks) => {
      const guide = typeof guideOrId === 'string' ? FEATURE_GUIDES[guideOrId] : guideOrId;
      if (!guide) return;
      useSheetStore.getState().present(guide, callbacks);
    };

    const isFeatureNew = (featureId: NewFeatureId) => !useDiscoveryStore((s) => s.seen[featureId]);

    return {
      triggerFeature,
      presentGuide,
      dismiss,
      isFeatureNew,
    };
  };
}

/**
 * Imperative logic for triggering a feature guide (non-hook).
 * Safe to call in event handlers or outside React.
 */
export function triggerFeatureGuideLogic(
  featureId: NewFeatureId,
  discoveryStore: ReturnType<typeof createFeatureDiscoveryStore>,
  sheetStore: ReturnType<typeof createFeatureSheetStore>
) {
  const wasNew = !discoveryStore.getState().seen[featureId];
  const guide = FEATURE_GUIDES[featureId];

  discoveryStore.getState().markSeen(featureId);

  if (wasNew && guide) {
    setTimeout(() => {
      sheetStore.getState().present(guide);
    }, 180);
  }
}

/**
 * Imperative logic for presenting a guide (non-hook).
 */
export function presentGuideLogic(
  guideOrId: GuideId | FeatureGuideContent,
  sheetStore: ReturnType<typeof createFeatureSheetStore>,
  callbacks?: FeatureSheetCallbacks
) {
  const guide = typeof guideOrId === 'string' ? FEATURE_GUIDES[guideOrId] : guideOrId;
  if (!guide) return;
  sheetStore.getState().present(guide, callbacks);
}
