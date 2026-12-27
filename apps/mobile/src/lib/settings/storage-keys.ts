import { STORAGE_KEY as FEATURE_DISCOVERY_KEY } from "@repo/utils/stores";

/**
 * Centralized registry of all local AsyncStorage keys used by iKeen Mobile.
 * Never hardcode raw storage key strings across components or services.
 */
export const STORAGE_KEYS = {
  FEATURE_DISCOVERY: FEATURE_DISCOVERY_KEY,
  ONBOARDING: "@ikeen_onboarded",
  APP_SETTINGS: "ikeen-app-settings",
  RECENT_SEARCHES: "@recent_searches",
  UPDATE_DISMISS_COUNT: "update.dismiss.count",
  REGISTERED_PUSH_TOKEN: "@ikeen_registered_push_token",
  MEDIA_OUTBOX_SEEDED: "@ikeen/media_outbox_seeded_v1",
} as const;

export type StorageKeyId = keyof typeof STORAGE_KEYS;
