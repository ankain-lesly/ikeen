import { useCallback, useEffect } from "react";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import type { ReminderRepeat } from "@repo/types";
import { computeNextDueAt, reconcileIntervalOccurrence } from "@repo/utils";
import {
  listUpcomingReminders,
  updateReminder,
} from "@/lib/queries/reminders";
import { useSyncStore } from "@/lib/sync/use-sync";

interface FiredReminderPayload {
  id: string;
  noteId?: string | null;
  title: string;
  body: string;
  dueAtMs: number;
}

/**
 * Keeps the native Rust background reminder scheduler in sync with local SQLite
 * and handles "reminder:fired" events to advance recurring reminders or mark
 * one-shot reminders completed.
 */
export function useDesktopReminders(
  isInitialized: boolean,
  remindersCount: number,
  onReminderMutated?: () => void,
) {
  const lastSyncedAt = useSyncStore((s) => s.lastSyncedAt);

  const pushRemindersToRust = useCallback(async () => {
    if (!isInitialized) return;
    try {
      const upcoming = await listUpcomingReminders();
      const payload = upcoming
        .map((r) => {
          const dueAtMs = Date.parse(r.dueAt);
          if (Number.isNaN(dueAtMs)) return null;
          return {
            id: r.id,
            noteId: r.noteId ?? null,
            title: r.title?.trim() || "iKeen Reminder",
            body:
              r.repeat && r.repeat !== "none"
                ? `Recurring reminder (${r.repeat})`
                : "Reminder is due now",
            dueAtMs,
          };
        })
        .filter((x): x is NonNullable<typeof x> => x !== null);

      await invoke("sync_scheduled_reminders", { reminders: payload });
    } catch {
      // Ignore when running outside Tauri runtime (e.g. browser preview)
    }
  }, [isInitialized]);

  // Sync queue to Rust on init, reminder count changes, and after sync pulls
  useEffect(() => {
    void pushRemindersToRust();
  }, [pushRemindersToRust, remindersCount, lastSyncedAt]);

  // Advance recurring or complete one-shot reminders when Rust fires them
  useEffect(() => {
    if (!isInitialized) return;
    let unlisten: (() => void) | undefined;

    void listen<FiredReminderPayload>("reminder:fired", async (event) => {
      const fired = event.payload;
      try {
        const upcoming = await listUpcomingReminders();
        const match = upcoming.find((r) => r.id === fired.id);
        if (!match) return;

        const repeat = (match.repeat || "none") as ReminderRepeat;
        if (repeat === "none") {
          await updateReminder(match.id, { isCompleted: true });
        } else if (repeat === "interval" && match.repeatInterval) {
          const rec = reconcileIntervalOccurrence(
            match.dueAt,
            match.repeatInterval,
            match.repeatCount ?? 0,
            match.maxRepeats ?? undefined,
          );
          if (rec.isExhausted) {
            await updateReminder(match.id, {
              isCompleted: true,
              repeatCount: rec.nextCount,
            });
          } else {
            await updateReminder(match.id, {
              dueAt: rec.nextDueAt,
              repeatCount: rec.nextCount,
            });
          }
        } else {
          const nextDueAt = computeNextDueAt(match.dueAt, repeat);
          await updateReminder(match.id, {
            dueAt: nextDueAt,
            repeatCount: (match.repeatCount ?? 0) + 1,
          });
        }

        onReminderMutated?.();
        await pushRemindersToRust();
      } catch (err: unknown) {
        console.warn("[DesktopReminders:HandleFiredError]", err);
      }
    }).then((fn) => {
      unlisten = fn;
    });

    return () => {
      unlisten?.();
    };
  }, [isInitialized, onReminderMutated, pushRemindersToRust]);
}
