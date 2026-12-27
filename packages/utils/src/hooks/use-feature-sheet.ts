/**
 * Shared feature sheet hook for cross-platform feature discovery.
 *
 * Extracted from the pulse doc P0 #1 recommendation:
 * "Move FEATURE_GUIDES and FeatureGuideContent types to @repo/types/settings.ts,
 * create shared hook in @repo/utils/hooks/use-feature-sheet.ts".
 *
 * Each platform imports this hook and provides platform-specific storage
 * via setupFeatureSheetPlugins(). The hook remains storage-agnostic.
 *
 * Usage in platform store initialization:
 *   import { setupFeatureSheetPlugins } from '@repo/utils/hooks/use-feature-sheet';
 *   setupFeatureSheetPlugins({
 *     isFeatureSeen: (id) => useFeatureDiscoveryStore.getState().seen[id],
 *     markFeatureSeen: (id) => useFeatureDiscoveryStore.getState().markSeen(id),
 *     presentGuideInHost: (guide) => useFeatureSheetStore.getState().present(guide),
 *     dismissFromHost: () => useFeatureSheetStore.getState().dismiss,
 *   });
 *
 *   const { triggerFeature, presentGuide, dismiss, isFeatureNew } = useFeatureSheet();
 */
import { FEATURE_GUIDES } from '@repo/types';
import type { NewFeatureId, GuideId, FeatureGuideContent } from '@repo/types';

let _isFeatureSeen: (featureId: NewFeatureId) => boolean = () => false;
let _markFeatureSeen: (featureId: NewFeatureId) => void = () => {};
let _presentGuideInHost: (guide: FeatureGuideContent) => void = () => {};
let _dismissFromHost: () => void = () => {};

/**
 * Sets up the platform plugins for the shared hook.
 * Each platform calls this once after creating their stores.
 */
export function setupFeatureSheetPlugins(plugins: {
  isFeatureSeen: (featureId: NewFeatureId) => boolean;
  markFeatureSeen: (featureId: NewFeatureId) => void;
  presentGuideInHost: (guide: FeatureGuideContent) => void;
  dismissFromHost: () => void;
}): void {
  _isFeatureSeen = plugins.isFeatureSeen;
  _markFeatureSeen = plugins.markFeatureSeen;
  _presentGuideInHost = plugins.presentGuideInHost;
  _dismissFromHost = plugins.dismissFromHost;
}

/**
 * Unified hook for feature discovery & Feature Guide Sheet presentation.
 *
 * Returns { triggerFeature, presentGuide, dismiss, isFeatureNew }.
 * The hook uses plugins set up via setupFeatureSheetPlugins().
 *
 * Typical usage after setupFeatureSheetPlugins():
 *   const { triggerFeature, presentGuide, dismiss, isFeatureNew } = useFeatureSheet();
 *
 *   // In a press handler:
 *   triggerFeature('library'); // Marks seen and shows guide if first time
 */
export function useFeatureSheet() {
  const triggerFeature = (featureId: NewFeatureId) => {
    const wasNew = !_isFeatureSeen(featureId);
    const guide = FEATURE_GUIDES[featureId];

    _markFeatureSeen(featureId);

    if (wasNew && guide) {
      // Yield briefly so navigation or an underlying picker sheet starts first, then overlay on top
      setTimeout(() => {
        _presentGuideInHost(guide);
      }, 180);
    }
  };

  const presentGuide = (guideOrId: GuideId | FeatureGuideContent) => {
    const guide =
      typeof guideOrId === 'string' ? FEATURE_GUIDES[guideOrId] : guideOrId;
    if (!guide) return;
    _presentGuideInHost(guide);
  };

  const dismiss = () => {
    _dismissFromHost();
  };

  const isFeatureNew = (featureId: NewFeatureId) => !_isFeatureSeen(featureId);

  return {
    triggerFeature,
    presentGuide,
    dismiss,
    isFeatureNew,
  };
}