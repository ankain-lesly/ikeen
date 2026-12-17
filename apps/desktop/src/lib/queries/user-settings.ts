import { eq } from 'drizzle-orm';
import { create } from 'zustand';
import {
  stripLocalBackground,
  type BackgroundSettings,
  type UserSettings,
  type UserSettingsRecord,
} from '@repo/types';
import { db } from '@/db/client';
import { userSettings } from '@/db/schema';
import { enqueueOutbox } from '@/lib/sync/outbox';
import { useAuthStore } from '@/stores/use-auth-store';
import { shouldApplySyncUpdate } from './query-utils';

function getCurrentUserId(): string | null {
  return useAuthStore.getState().user?.id ?? null;
}

export function getUserSettingsRowId(userId: string | null = getCurrentUserId()): string {
  return `user_settings:${userId ?? 'guest'}`;
}

function parseBackground(raw: string | null | undefined): BackgroundSettings | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as BackgroundSettings) : null;
  } catch {
    return null;
  }
}

interface UserSettingsStoreState {
  settings: UserSettings;
  loaded: boolean;
  setSettings: (settings: UserSettings) => void;
  refresh: () => Promise<void>;
}

export const useUserSettingsStore = create<UserSettingsStoreState>((set) => ({
  settings: {},
  loaded: false,
  setSettings: (settings) => set({ settings, loaded: true }),
  refresh: async () => {
    const next = await getUserSettings();
    set({ settings: next, loaded: true });
  },
}));

export async function getUserSettings(
  userId: string | null = getCurrentUserId(),
): Promise<UserSettings> {
  try {
    const [row] = await db
      .select()
      .from(userSettings)
      .where(eq(userSettings.id, getUserSettingsRowId(userId)))
      .limit(1);
    return { background: parseBackground(row?.background) };
  } catch (err: unknown) {
    console.error('[Queries:getUserSettings:Error]', err);
    return {};
  }
}

export async function updateUserSettings(
  patch: Partial<UserSettings>,
  userId: string | null = getCurrentUserId(),
): Promise<UserSettings> {
  const rowId = getUserSettingsRowId(userId);
  const now = new Date().toISOString();
  const [existing] = await db
    .select()
    .from(userSettings)
    .where(eq(userSettings.id, rowId))
    .limit(1);

  const nextBackground =
    patch.background !== undefined ? patch.background : parseBackground(existing?.background);
  const serialized = nextBackground ? JSON.stringify(nextBackground) : null;

  if (existing) {
    await db.update(userSettings).set({ background: serialized, updatedAt: now }).where(eq(userSettings.id, rowId));
  } else {
    await db.insert(userSettings).values({
      id: rowId,
      userId: userId ?? null,
      background: serialized,
      createdAt: now,
      updatedAt: now,
    });
  }

  const nextSettings: UserSettings = { background: nextBackground };
  useUserSettingsStore.getState().setSettings(nextSettings);

  const syncBg = stripLocalBackground(nextBackground);
  if (syncBg !== undefined) {
    await enqueueOutbox('user_settings', rowId, 'upsert', { background: syncBg });
  }

  return nextSettings;
}

export async function reconcileUserBackgroundUrl(
  rowId: string,
  localUri: string,
  remoteUrl: string,
): Promise<void> {
  const [existing] = await db
    .select()
    .from(userSettings)
    .where(eq(userSettings.id, rowId))
    .limit(1);
  const bg = parseBackground(existing?.background);
  if (!bg || bg.type !== 'image' || bg.localUri !== localUri) return;
  await updateUserSettings({ background: { ...bg, value: remoteUrl } }, existing?.userId ?? null);
}

export async function upsertUserSettingsFromSync(
  record: UserSettingsRecord,
  userId: string | null = getCurrentUserId(),
): Promise<void> {
  const targetUserId = userId ?? record.userId ?? null;
  const rowId = getUserSettingsRowId(targetUserId);
  const [existing] = await db
    .select({ updatedAt: userSettings.updatedAt })
    .from(userSettings)
    .where(eq(userSettings.id, rowId))
    .limit(1);

  if (!shouldApplySyncUpdate(existing?.updatedAt, record.updatedAt)) return;

  const serialized = record.background ? JSON.stringify(record.background) : null;
  if (existing) {
    await db
      .update(userSettings)
      .set({ background: serialized, updatedAt: record.updatedAt })
      .where(eq(userSettings.id, rowId));
  } else {
    await db.insert(userSettings).values({
      id: rowId,
      userId: targetUserId,
      background: serialized,
      createdAt: record.createdAt || record.updatedAt,
      updatedAt: record.updatedAt,
    });
  }

  useUserSettingsStore.getState().setSettings({ background: record.background ?? null });
}
