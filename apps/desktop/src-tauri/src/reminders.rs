use serde::{Deserialize, Serialize};
use std::collections::HashSet;
use std::sync::{Arc, Mutex};
use std::time::{Duration, SystemTime, UNIX_EPOCH};
use tauri::{AppHandle, Emitter, Manager, State};
use tauri_plugin_notification::NotificationExt;

const POLL_INTERVAL_SECS: u64 = 15;
const CATCHUP_WINDOW_MS: i64 = 24 * 60 * 60 * 1000; // 24 hours

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ScheduledReminder {
    pub id: String,
    pub note_id: Option<String>,
    pub title: String,
    pub body: String,
    pub due_at_ms: i64,
    #[serde(default)]
    pub fired: bool,
}

#[derive(Default)]
pub struct ReminderSchedulerState {
    reminders: Arc<Mutex<Vec<ScheduledReminder>>>,
}

fn current_epoch_ms() -> i64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis() as i64)
        .unwrap_or(0)
}

#[tauri::command]
pub fn sync_scheduled_reminders(
    state: State<'_, ReminderSchedulerState>,
    reminders: Vec<ScheduledReminder>,
) {
    if let Ok(mut guard) = state.reminders.lock() {
        let already_fired: HashSet<(String, i64)> = guard
            .iter()
            .filter(|r| r.fired)
            .map(|r| (r.id.clone(), r.due_at_ms))
            .collect();

        *guard = reminders
            .into_iter()
            .map(|mut r| {
                if already_fired.contains(&(r.id.clone(), r.due_at_ms)) {
                    r.fired = true;
                }
                r
            })
            .collect();
    }
}

pub fn spawn_reminder_loop(app: AppHandle) {
    std::thread::spawn(move || loop {
        let now_ms = current_epoch_ms();
        let cutoff_ms = now_ms - CATCHUP_WINDOW_MS;
        let mut to_fire: Vec<ScheduledReminder> = Vec::new();

        if let Some(state) = app.try_state::<ReminderSchedulerState>() {
            if let Ok(mut guard) = state.reminders.lock() {
                for item in guard.iter_mut() {
                    if !item.fired && item.due_at_ms <= now_ms && item.due_at_ms >= cutoff_ms {
                        item.fired = true;
                        to_fire.push(item.clone());
                    }
                }
            }
        }

        for reminder in to_fire {
            let _ = app
                .notification()
                .builder()
                .title(&reminder.title)
                .body(&reminder.body)
                .show();

            let _ = app.emit("reminder:fired", &reminder);
        }

        std::thread::sleep(Duration::from_secs(POLL_INTERVAL_SECS));
    });
}
