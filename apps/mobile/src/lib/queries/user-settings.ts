import { useMemo } from 'react';
import { eq } from 'drizzle-orm';
import { useLiveQuery } from 'drizzle-orm/expo-sqlite';
import * as Crypto from 'expo-crypto';
import {
  parseBackground,
  stripLocalBackground,
  type UserSettings,
  type UserSettingsRecord,
} from '@repo/types';
import { db } from '@/db/client';
import { userSettings } from '@/db/schema';
import { enqueueOutbox } from '@/lib/sync/outbox';
import { useAuthStore } from '@/lib/auth/auth-store';
import { currentAuthUserId } from './owner';

export function getUserSettingsRowId(userId: string | null = currentAuthUserId()): string {
  return `user_settings:${userId ?? 'guest'}`;
}

export function useLiveUserSettings(fetch = true): { settings: UserSettings; rowId: string } {
  // TODO: only fetch when no override is provide to optimize states -> Is this approach valid?
  // if(!fetch) return {settings: {background: null}}

  const userId = useAuthStore((s) => s.user?.id ?? null);
  const rowId = getUserSettingsRowId(userId);
  const { data } = useLiveQuery(
    db.select().from(userSettings).where(eq(userSettings.id, rowId)).limit(1),
    [rowId],
  );
  const background = useMemo(() => parseBackground(data?.[0]?.background), [data]);
  return { settings: { background }, rowId };
}

export async function updateUserSettings(
  patch: Partial<UserSettings>,
  userId: string | null = currentAuthUserId(),
): Promise<UserSettings> {
  const rowId = getUserSettingsRowId(userId);
  const now = new Date().toISOString();
  const [existing] = await db
    .select()
    .from(userSettings)
    .where(eq(userSettings.id, rowId))
    .limit(1);

  const prevBackground = parseBackground(existing?.background);
  const nextBackground =
    patch.background !== undefined ? patch.background : prevBackground;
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

  const syncBg = stripLocalBackground(nextBackground);
  if (syncBg !== undefined) {
    await enqueueOutbox('user_settings', rowId, 'upsert', { background: syncBg });
  } else if (
    nextBackground?.type === 'image' &&
    nextBackground.localUri &&
    nextBackground.localUri !== prevBackground?.localUri
  ) {
    const { enqueueMediaUpload, processMediaUploadQueue } = await import('@/lib/media/upload-service');
    await enqueueMediaUpload({
      id: Crypto.randomUUID(),
      entity: 'user_background',
      entityId: rowId,
      localUri: nextBackground.localUri,
    });
    void processMediaUploadQueue();
  }

  return { background: nextBackground };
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
  userId: string | null = currentAuthUserId(),
): Promise<void> {
  const targetUserId = userId ?? record.userId ?? null;
  const rowId = getUserSettingsRowId(targetUserId);
  const [existing] = await db
    .select({ updatedAt: userSettings.updatedAt })
    .from(userSettings)
    .where(eq(userSettings.id, rowId))
    .limit(1);

  if (existing && new Date(existing.updatedAt) > new Date(record.updatedAt)) return;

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
}
