import {
  createFeatureDiscoveryStore,
  createFeatureSheetStore,
  createFeatureSheetHook,
  triggerFeatureGuideLogic,
  presentGuideLogic
} from '@repo/utils';
import { createJSONStorage } from 'zustand/middleware';
import AsyncStorage from '@react-native-async-storage/async-storage';
import type { NewFeatureId, GuideId, FeatureGuideContent, FeatureSheetCallbacks } from '@repo/types';

export const useFeatureDiscoveryStore = createFeatureDiscoveryStore(
  createJSONStorage(() => AsyncStorage)
);

export const useFeatureSheetStore = createFeatureSheetStore();

// Reactive Hook: Use inside components
export const useFeatureSheet = createFeatureSheetHook(useFeatureDiscoveryStore, useFeatureSheetStore);

// Imperative Actions: Use in event handlers or outside React components
export function markFeatureSeen(id: NewFeatureId): void {
  useFeatureDiscoveryStore.getState().markSeen(id);
}

export function triggerFeatureGuide(featureId: NewFeatureId): void {
  triggerFeatureGuideLogic(featureId, useFeatureDiscoveryStore, useFeatureSheetStore);
}

export function presentGuide(
  guideOrId: GuideId | FeatureGuideContent,
  callbacks?: FeatureSheetCallbacks,
): void {
  presentGuideLogic(guideOrId, useFeatureSheetStore, callbacks);
}

export function useIsFeatureNew(id: NewFeatureId): boolean {
  return useFeatureDiscoveryStore((s) => !s.seen[id]);
}
