import { useMemo } from 'react';
import * as Crypto from 'expo-crypto';
import { and, asc, eq, isNull, ne, sql, type SQL } from 'drizzle-orm';
import { useLiveQuery } from 'drizzle-orm/expo-sqlite';
import { computeNextDueAt, getNextOccurrence, reconcileIntervalOccurrence } from '@repo/utils';

import { db } from '@/db/client';
import { reminders, notes } from '@/db/schema';
import type {
  Reminder,
  CreateReminderInput,
  UpdateReminderInput,
  ReminderRepeat,
} from '@/lib/types/reminders';
import { enqueueOutbox } from '@/lib/sync/outbox';
import { currentAuthUserId, ownerCondition } from './owner';
import { touchNote } from './notes';
import {
  scheduleReminderNotification,
  cancelReminderNotification,
} from '@/lib/services/notification.service';

// ============================================================================
// Live Queries
// ============================================================================

/**
 * Live reactive hook returning non-deleted reminders for a specific note.
 */
export function useLiveRemindersForNote(noteId: string | null | undefined) {
  const query = db
    .select()
    .from(reminders)
    .where(
      and(
        noteId ? eq(reminders.noteId, noteId) : sql`1 = 0`,
        isNull(reminders.deletedAt)
      )
    )
    .orderBy(asc(reminders.dueAt));

  return useLiveQuery(query, [noteId ?? '']);
}

/**
 * Live hook returning upcoming uncompleted reminders across all notes.
 */
export function useLiveUpcomingReminders(limit = 20) {
  const userId = currentAuthUserId();

  const query = useMemo(() => {
    const now = new Date().toISOString();
    const conditions: SQL[] = [
      ownerCondition(reminders.userId, userId),
      isNull(reminders.deletedAt),
      eq(reminders.isCompleted, false),
      sql`${reminders.dueAt} >= ${now}`,
    ];

    return db
      .select({
        reminder: reminders,
        noteTitle: notes.title,
      })
      .from(reminders)
      .leftJoin(notes, eq(reminders.noteId, notes.id))
      .where(and(...conditions))
      .orderBy(asc(reminders.dueAt))
      .limit(limit);
  }, [userId, limit]);

  return useLiveQuery(query, [userId, limit]);
}

// ============================================================================
// Mutations
// ============================================================================

/**
 * Creates a single reminder for a note.
 */
export async function createReminder(
  input: CreateReminderInput,
  userId: string | null = currentAuthUserId()
): Promise<Reminder> {
  const now = new Date().toISOString();
  const id = input.id ?? Crypto.randomUUID();

  console.log({input})
  
  const newReminder: Reminder = {
    id,
    userId,
    noteId: input.noteId ?? null,
    title: input.title ?? '',
    dueAt: input.dueAt,
    repeat: input.repeat ?? 'none',
    repeatInterval: input.repeatInterval ?? null,
    maxRepeats: input.maxRepeats ?? null,
    repeatCount: input.repeatCount ?? 0,
    isCompleted: input.isCompleted ?? false,
    notificationId: null,
    createdAt: now,
    updatedAt: now,
    deletedAt: null,
  };

  await db.insert(reminders).values(newReminder);

  // Retrieve note title for notification content
  let noteTitle = '';
  if (newReminder.noteId) {
    const [note] = await db
      .select({ title: notes.title })
      .from(notes)
      .where(eq(notes.id, newReminder.noteId))
      .limit(1);
    noteTitle = note?.title ?? '';
  }

  // Schedule native OS notification
  const notificationId = await scheduleReminderNotification(newReminder, noteTitle);
  if (notificationId) {
    newReminder.notificationId = notificationId;
    await db
      .update(reminders)
      .set({ notificationId })
      .where(eq(reminders.id, id));
  }

  // Enqueue outbox mutation for sync
  await enqueueOutbox('reminders', id, 'upsert', newReminder);

  if (newReminder.noteId) {
    await touchNote(newReminder.noteId);
  }

  return newReminder;
}

/**
 * Batch creates reminders across multiple selected notes.
 */
export async function batchCreateReminders(
  noteIds: string[],
  input: Omit<CreateReminderInput, 'noteId'>,
  userId: string | null = currentAuthUserId()
): Promise<Reminder[]> {
  const createdList: Reminder[] = [];

  for (const noteId of noteIds) {
    const reminder = await createReminder(
      {
        ...input,
        noteId,
      },
      userId
    );
    createdList.push(reminder);
  }

  return createdList;
}

/**
 * Updates an existing reminder.
 */
export async function updateReminder(
  id: string,
  input: UpdateReminderInput
): Promise<Reminder | null> {
  const now = new Date().toISOString();

  const [existing] = await db
    .select()
    .from(reminders)
    .where(eq(reminders.id, id))
    .limit(1);

  if (!existing) return null;

  const updatedFields = {
    ...input,
    updatedAt: now,
  };

  await db
    .update(reminders)
    .set(updatedFields)
    .where(eq(reminders.id, id));

  const [updated] = await db
    .select()
    .from(reminders)
    .where(eq(reminders.id, id))
    .limit(1);

  if (updated) {
    // Reschedule or cancel notification based on updated state
    let noteTitle = '';
    if (updated.noteId) {
      const [note] = await db
        .select({ title: notes.title })
        .from(notes)
        .where(eq(notes.id, updated.noteId))
        .limit(1);
      noteTitle = note?.title ?? '';
    }

    if (updated.isCompleted || updated.deletedAt) {
      await cancelReminderNotification(id);
    } else {
      const notificationId = await scheduleReminderNotification(updated as Reminder, noteTitle);
      if (notificationId && notificationId !== updated.notificationId) {
        await db
          .update(reminders)
          .set({ notificationId })
          .where(eq(reminders.id, id));
        updated.notificationId = notificationId;
      }
    }

    await enqueueOutbox('reminders', id, 'upsert', updatedFields);

    if (updated.noteId) {
      await touchNote(updated.noteId);
    }
  }

  return (updated as Reminder) ?? null;
}

export { computeNextDueAt, getNextOccurrence };

/**
 * Scans active recurring reminders where dueAt <= now and !isCompleted,
 * advancing dueAt to the next future occurrence in DB, rescheduling notification,
 * and pushing updates to sync outbox.
 */
export async function catchupAndReconcileRecurringReminders(): Promise<number> {
  const now = new Date();
  const recurringActive = await db
    .select()
    .from(reminders)
    .where(
      and(
        isNull(reminders.deletedAt),
        eq(reminders.isCompleted, false),
        ne(reminders.repeat, 'none')
      )
    );

  let updatedCount = 0;
  for (const item of recurringActive) {
    const dueDate = new Date(item.dueAt);
    if (!isNaN(dueDate.getTime()) && dueDate.getTime() <= now.getTime() - 5_000) {
      if (item.repeat === 'interval' && item.repeatInterval && item.repeatInterval >= 60) {
        const reconciliation = reconcileIntervalOccurrence(
          item.dueAt,
          item.repeatInterval,
          item.maxRepeats ?? 10,
          item.repeatCount ?? 0,
          now
        );
        if (reconciliation.isExhausted) {
          // Maximum repeat iterations reached: complete reminder and cancel OS alarm
          await updateReminder(item.id, {
            isCompleted: true,
            repeatCount: reconciliation.nextCount,
          });
          await cancelReminderNotification(item.id);
          updatedCount++;
        } else if (reconciliation.nextDueAt !== item.dueAt) {
          await updateReminder(item.id, {
            dueAt: reconciliation.nextDueAt,
            repeatCount: reconciliation.nextCount,
          });
          updatedCount++;
        }
      } else {
        const nextDueAt = getNextOccurrence(item.dueAt, item.repeat as ReminderRepeat, now);
        if (nextDueAt !== item.dueAt) {
          await updateReminder(item.id, { dueAt: nextDueAt });
          updatedCount++;
        }
      }
    }
  }
  return updatedCount;
}

/**
 * Toggles a reminder's completion state.
 * For repeating reminders, completing advances dueAt to the next occurrence,
 * or marks completed if an interval reminder has reached its maxRepeats limit.
 */
export async function toggleReminderCompleted(id: string): Promise<boolean> {
  const [existing] = await db
    .select()
    .from(reminders)
    .where(eq(reminders.id, id))
    .limit(1);

  if (!existing) return false;

  // If recurring and currently uncompleted, advance dueAt to next cycle instead of terminating
  if (!existing.isCompleted && existing.repeat && existing.repeat !== 'none') {
    if (existing.repeat === 'interval' && existing.repeatInterval) {
      const nextCount = (existing.repeatCount ?? 0) + 1;
      const maxRepeats = existing.maxRepeats ?? 10;
      if (nextCount >= maxRepeats) {
        // Reached maximum allowed repeats: finalize as completed
        await updateReminder(id, {
          isCompleted: true,
          repeatCount: nextCount,
        });
        await cancelReminderNotification(id);
        return true;
      }

      const nextDueAt = computeNextDueAt(
        existing.dueAt,
        existing.repeat as ReminderRepeat,
        existing.repeatInterval
      );
      await updateReminder(id, {
        dueAt: nextDueAt,
        repeatCount: nextCount,
        isCompleted: false,
      });
      return false;
    }

    const nextDueAt = computeNextDueAt(existing.dueAt, existing.repeat as ReminderRepeat);
    await updateReminder(id, {
      dueAt: nextDueAt,
      isCompleted: false,
    });
    return false;
  }

  const nextCompleted = !existing.isCompleted;
  await updateReminder(id, { isCompleted: nextCompleted });
  return nextCompleted;
}

/**
 * Soft deletes a reminder and clears its OS notification.
 */
export async function deleteReminder(id: string): Promise<void> {
  const [existing] = await db
    .select({ noteId: reminders.noteId })
    .from(reminders)
    .where(eq(reminders.id, id))
    .limit(1);

  const now = new Date().toISOString();

  await db
    .update(reminders)
    .set({ deletedAt: now, updatedAt: now })
    .where(eq(reminders.id, id));

  await cancelReminderNotification(id);
  await enqueueOutbox('reminders', id, 'delete', { deletedAt: now });

  if (existing?.noteId) {
    await touchNote(existing.noteId);
  }
}

/**
 * Upserts a reminder pulled from sync.
 */
export async function upsertReminderFromSync(r: Reminder): Promise<void> {
  const [existing] = await db
    .select()
    .from(reminders)
    .where(eq(reminders.id, r.id))
    .limit(1);

  if (existing) {
    const localUpdatedAt = new Date(existing.updatedAt).getTime();
    const incomingUpdatedAt = new Date(r.updatedAt).getTime();

    if (incomingUpdatedAt >= localUpdatedAt) {
      await db.update(reminders).set(r).where(eq(reminders.id, r.id));
    }
  } else {
    await db.insert(reminders).values(r);
  }

  if (existing?.notificationId) {
    await cancelReminderNotification(existing.notificationId);
  }

  if (r.isCompleted || r.deletedAt) {
    await cancelReminderNotification(r.id);
    await db
      .update(reminders)
      .set({ notificationId: null })
      .where(eq(reminders.id, r.id));
  } else {
    // Schedule incoming reminder if future and persist its local notificationId
    let noteTitle = '';
    if (r.noteId) {
      const [note] = await db
        .select({ title: notes.title })
        .from(notes)
        .where(eq(notes.id, r.noteId))
        .limit(1);
      noteTitle = note?.title ?? '';
    }
    const notificationId = await scheduleReminderNotification(r, noteTitle);
    if (notificationId) {
      await db
        .update(reminders)
        .set({ notificationId })
        .where(eq(reminders.id, r.id));
    }
  }
}
