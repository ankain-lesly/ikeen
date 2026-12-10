import * as Notifications from 'expo-notifications';
import notifee, {
  AlarmType,
  AndroidImportance,
  AndroidStyle,
  EventType,
  RepeatFrequency,
  TriggerType,
  type Notification,
  type TimestampTrigger,
} from 'react-native-notify-kit';
import { File } from 'expo-file-system';
import { Linking, Platform } from 'react-native';
import type { Reminder } from '@repo/types';
import { getNoteBlocks } from '@/lib/queries/note-blocks';
import { cacheRemoteMediaLocally } from '@/lib/media/upload-service';

export const NOTIFICATION_CHANNEL_ID = 'reminders';
export const NOTIFICATION_SOUND = 'notification.wav';
const ANDROID_NOTIFICATION_SOUND = 'notification';
export const REMINDER_CATEGORY_ID = 'reminder-actions';
export const ACTION_COMPLETE_REMINDER = 'COMPLETE_REMINDER';
export const ACTION_VIEW_NOTE = 'VIEW_NOTE';

const MAX_INTERVAL_BATCH = 15;

// Configure default foreground display for remote pushes handled by expo-notifications
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
    shouldShowBanner: true,
    shouldPresentAlert: true,
    shouldShowList: true,
    priority: Notifications.AndroidNotificationPriority.HIGH,
  }),
});

/**
 * Resolves the first image attachment URI for a note (if any).
 * Prefers a verified local file:// URI; falls back to caching remote image URLs locally
 * so both Android BigPictureStyle and iOS attachments render reliably offline.
 */
async function resolveNoteNotificationImage(noteId?: string | null): Promise<string | undefined> {
  if (!noteId) return undefined;

  try {
    const blocks = await getNoteBlocks(noteId);
    for (const block of blocks) {
      if (block.type !== 'media' || !Array.isArray(block.content)) continue;

      for (const item of block.content) {
        if (item.mediaType !== 'image') continue;

        if (item.localUri) {
          try {
            const localFile = new File(item.localUri);
            if (localFile.exists) {
              return item.localUri;
            }
          } catch {
            // Fall through to remote URL caching
          }
        }

        if (item.url && /^https?:\/\//i.test(item.url)) {
          const cached = await cacheRemoteMediaLocally(item, block.id);
          if (cached) return cached;
          // On Android, NotifyKit can also load remote HTTP(S) images directly
          if (Platform.OS === 'android') {
            return item.url;
          }
        }
      }
    }
  } catch (err) {
    console.warn('[ReminderService] Failed to resolve note notification image:', err);
  }

  return undefined;
}

/**
 * Configures interactive notification action buttons ("Mark Done" and "View Note") for iOS.
 */
export async function ensureReminderCategoryAsync(): Promise<void> {
  if (Platform.OS !== 'ios') return;

  try {
    await notifee.setNotificationCategories([
      {
        id: REMINDER_CATEGORY_ID,
        actions: [
          {
            id: ACTION_COMPLETE_REMINDER,
            title: 'Mark Done',
            foreground: false,
          },
          {
            id: ACTION_VIEW_NOTE,
            title: 'View Note',
            foreground: true,
          },
        ],
      },
    ]);
  } catch (err) {
    console.warn('[ReminderService] Failed to set reminder category:', err);
  }
}

/**
 * Ensures the Android notification channel is configured with high priority and custom sound,
 * and registers iOS notification action categories.
 */
export async function ensureReminderChannelAsync(): Promise<void> {
  await ensureReminderCategoryAsync();

  if (Platform.OS === 'android') {
    try {
      await notifee.createChannel({
        id: NOTIFICATION_CHANNEL_ID,
        name: 'Note Reminders',
        importance: AndroidImportance.HIGH,
        sound: ANDROID_NOTIFICATION_SOUND,
        vibration: true,
        vibrationPattern: [250, 250, 250, 250],
        lights: true,
        lightColor: '#004040',
        badge: true,
      });
    } catch (err) {
      console.warn('[ReminderService] Failed to create reminder channel:', err);
    }
  }
}

/**
 * Checks current notification permission status without prompting.
 */
export async function getNotificationPermissionsAsync(): Promise<{
  granted: boolean;
  canAskAgain: boolean;
  status: Notifications.PermissionStatus;
}> {
  const settings = await Notifications.getPermissionsAsync();
  return {
    granted:
      settings.granted ||
      settings.ios?.status === Notifications.IosAuthorizationStatus.PROVISIONAL,
    canAskAgain: settings.canAskAgain,
    status: settings.status,
  };
}

/**
 * Prompts user for notification permissions.
 */
export async function requestNotificationPermissionsAsync(): Promise<boolean> {
  await ensureReminderChannelAsync();
  const settings = await Notifications.requestPermissionsAsync({
    ios: {
      allowAlert: true,
      allowBadge: true,
      allowSound: true,
    },
  });
  return Boolean(
    settings.granted ||
      settings.ios?.status === Notifications.IosAuthorizationStatus.PROVISIONAL,
  );
}

/**
 * Directs the user to the native device application settings.
 */
export async function openDeviceNotificationSettings(): Promise<void> {
  if (Platform.OS === 'ios' || Platform.OS === 'android') {
    await Linking.openSettings();
  }
}

function buildReminderNotificationPayload(params: {
  id: string;
  title: string;
  body: string;
  data: Record<string, string>;
  imageUri?: string;
}): Notification {
  const { id, title, body, data, imageUri } = params;

  const androidConfig: NonNullable<Notification['android']> = {
    channelId: NOTIFICATION_CHANNEL_ID,
    smallIcon: 'notification_icon',
    color: '#212225',
    sound: ANDROID_NOTIFICATION_SOUND,
    pressAction: { id: 'default' },
    actions: [
      {
        title: 'Mark Done',
        pressAction: { id: ACTION_COMPLETE_REMINDER },
      },
      {
        title: 'View Note',
        pressAction: { id: ACTION_VIEW_NOTE, launchActivity: 'default' },
      },
    ],
  };

  if (imageUri) {
    androidConfig.largeIcon = imageUri;
    androidConfig.style = {
      type: AndroidStyle.BIGPICTURE,
      picture: imageUri,
    };
  }

  const iosConfig: NonNullable<Notification['ios']> = {
    categoryId: REMINDER_CATEGORY_ID,
    sound: NOTIFICATION_SOUND,
    foregroundPresentationOptions: {
      banner: true,
      list: true,
      sound: true,
      badge: false,
    },
  };

  if (imageUri && imageUri.startsWith('file://')) {
    iosConfig.attachments = [{ url: imageUri }];
  }

  return {
    id,
    title,
    body,
    data,
    android: androidConfig,
    ios: iosConfig,
  };
}

async function createTriggerWithExactFallback(
  notification: Notification,
  trigger: TimestampTrigger,
): Promise<void> {
  try {
    await notifee.createTriggerNotification(notification, {
      ...trigger,
      alarmManager: {
        type: AlarmType.SET_EXACT_AND_ALLOW_WHILE_IDLE,
      },
    });
  } catch {
    // Fallback to standard AlarmManager trigger if exact alarm permission is denied
    await notifee.createTriggerNotification(notification, {
      ...trigger,
      alarmManager: true,
    });
  }
}

/**
 * Schedules a local notification for an uncompleted reminder via react-native-notify-kit.
 */
export async function scheduleReminderNotification(
  reminder: Reminder,
  noteTitle?: string,
): Promise<string | null> {
  if (reminder.isCompleted || !!reminder.deletedAt) {
    await cancelReminderNotification(reminder.id);
    return null;
  }

  const rawTriggerDate = new Date(reminder.dueAt);
  if (isNaN(rawTriggerDate.getTime())) {
    return null;
  }

  const now = Date.now();
  const isInterval =
    reminder.repeat === 'interval' &&
    typeof reminder.repeatInterval === 'number' &&
    reminder.repeatInterval >= 60;

  let triggerTime = rawTriggerDate.getTime();

  if (isInterval) {
    const intervalMs = reminder.repeatInterval! * 1000;
    if (triggerTime <= now) {
      // Defensive guard: never drop or clamp an interval reminder to +2s;
      // advance cleanly to the next future interval slot.
      const elapsed = now - triggerTime;
      if (elapsed <= 60_000) {
        triggerTime = now + intervalMs;
      } else {
        const steps = Math.ceil(elapsed / intervalMs);
        triggerTime = triggerTime + steps * intervalMs;
      }
    }
  } else if (triggerTime <= now) {
    if (now - triggerTime <= 60_000) {
      triggerTime = now + 2000;
    } else {
      return null;
    }
  }

  // Ensure notification permissions are requested and granted
  const permissions = await getNotificationPermissionsAsync();
  if (!permissions.granted) {
    const granted = await requestNotificationPermissionsAsync();
    if (!granted) {
      console.warn('[ReminderService] Notification permissions not granted');
      return null;
    }
  }

  await ensureReminderChannelAsync();

  try {
    // Always cancel existing notifications for this reminder before rescheduling
    await cancelReminderNotification(reminder.id);

    const imageUri = await resolveNoteNotificationImage(reminder.noteId);
    const displayTitle = noteTitle?.trim() || 'Note Reminder';

    // =========================================================================
    // Interval Batch Pre-Scheduling
    // =========================================================================
    if (isInterval) {
      const maxRepeats = Math.min(100, Math.max(1, reminder.maxRepeats ?? 10));
      const currentCount = reminder.repeatCount ?? 0;
      const remainingRepeats = Math.max(0, maxRepeats - currentCount);

      if (remainingRepeats <= 0) {
        return null; // Sequence exhausted
      }

      const batchSize = Math.min(remainingRepeats, MAX_INTERVAL_BATCH);
      const intervalMs = reminder.repeatInterval! * 1000;

      for (let i = 0; i < batchSize; i++) {
        const occurrenceTime = triggerTime + i * intervalMs;
        const occurrenceNumber = currentCount + i + 1;
        const batchIdentifier = `reminder-${reminder.id}-${i}`;

        const notification = buildReminderNotificationPayload({
          id: batchIdentifier,
          title: displayTitle,
          body: `${reminder.title?.trim() || 'Scheduled interval reminder'} (${occurrenceNumber}/${maxRepeats})`,
          data: {
            noteId: reminder.noteId ?? '',
            reminderId: reminder.id,
            occurrenceIndex: String(occurrenceNumber),
            totalOccurrences: String(maxRepeats),
          },
          imageUri,
        });

        await createTriggerWithExactFallback(notification, {
          type: TriggerType.TIMESTAMP,
          timestamp: occurrenceTime,
        });
      }

      return `reminder-${reminder.id}-0`;
    }

    // =========================================================================
    // Regular Calendar Triggers (Daily, Weekly, Monthly, Yearly, 1-shot Date)
    // =========================================================================
    const identifier = `reminder-${reminder.id}`;
    let repeatFrequency: RepeatFrequency | undefined;

    if (reminder.repeat === 'daily') {
      repeatFrequency = RepeatFrequency.DAILY;
    } else if (reminder.repeat === 'weekly') {
      repeatFrequency = RepeatFrequency.WEEKLY;
    } else if (reminder.repeat === 'monthly') {
      repeatFrequency = RepeatFrequency.MONTHLY;
    }
    // Yearly and 'none' schedule as one-shot timestamp triggers;
    // catchupAndReconcileRecurringReminders advances yearly reminders on next cycle.

    const notification = buildReminderNotificationPayload({
      id: identifier,
      title: displayTitle,
      body:
        reminder.title?.trim() ||
        'You have a scheduled reminder for this note.',
      data: {
        noteId: reminder.noteId ?? '',
        reminderId: reminder.id,
      },
      imageUri,
    });

    await createTriggerWithExactFallback(notification, {
      type: TriggerType.TIMESTAMP,
      timestamp: triggerTime,
      ...(repeatFrequency !== undefined ? { repeatFrequency } : {}),
    });

    return identifier;
  } catch (err) {
    console.warn('[ReminderService] Failed to schedule notification:', err);
    return null;
  }
}

/**
 * Cancels all scheduled and displayed local notifications for a reminder (including batch occurrences).
 */
export async function cancelReminderNotification(reminderId: string): Promise<void> {
  try {
    const prefix = `reminder-${reminderId}`;
    const triggerIds = await notifee.getTriggerNotificationIds();
    const toCancel = triggerIds.filter((id) => id === prefix || id.startsWith(`${prefix}-`));

    if (!toCancel.includes(prefix)) {
      toCancel.push(prefix);
    }

    await Promise.all(
      toCancel.map(async (id) => {
        await notifee.cancelTriggerNotification(id).catch(() => {});
        await notifee.cancelDisplayedNotification(id).catch(() => {});
      }),
    );
  } catch (err) {
    console.warn('[ReminderService] Failed to cancel notification:', err);
  }
}

/**
 * Reconciles active, pending reminders with OS scheduled notifications.
 */
export async function reconcileScheduledNotifications(
  activeReminders: Reminder[],
  noteTitlesMap: Map<string, string>,
): Promise<void> {
  try {
    const scheduledIds = new Set(await notifee.getTriggerNotificationIds());

    for (const reminder of activeReminders) {
      if (reminder.isCompleted || !!reminder.deletedAt) continue;

      const triggerDate = new Date(reminder.dueAt);
      if (triggerDate.getTime() <= Date.now() && reminder.repeat !== 'interval') {
        continue;
      }

      const expectedId =
        reminder.repeat === 'interval'
          ? `reminder-${reminder.id}-0`
          : `reminder-${reminder.id}`;

      if (!scheduledIds.has(expectedId)) {
        const title = reminder.noteId
          ? noteTitlesMap.get(reminder.noteId)
          : undefined;
        await scheduleReminderNotification(reminder, title);
      }
    }
  } catch (err) {
    console.warn('[ReminderService] Reconciliation failed:', err);
  }
}

/**
 * Registers background event handler for NotifyKit local notification actions (e.g. "Mark Done").
 * Must be invoked at module load time so Android headless background tasks can handle presses.
 */
export function registerBackgroundNotificationHandler(
  onCompleteReminder: (reminderId: string) => Promise<void>,
): void {
  notifee.onBackgroundEvent(async ({ type, detail }) => {
    if (
      type === EventType.ACTION_PRESS &&
      detail.pressAction?.id === ACTION_COMPLETE_REMINDER
    ) {
      const reminderId = detail.notification?.data?.reminderId;
      if (typeof reminderId === 'string' && reminderId) {
        try {
          await onCompleteReminder(reminderId);
          await cancelReminderNotification(reminderId);
        } catch (err) {
          console.warn('[ReminderService] Background Mark Done failed:', err);
        }
      }
    }
  });
}
