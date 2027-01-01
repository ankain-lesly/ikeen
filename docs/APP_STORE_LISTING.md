# App Store Listing

Paste-ready listing copy for App Store Connect and Google Play Console. Counts are characters, including spaces and punctuation. This document is store metadata only. Launch, IAP, and review-checklist work lives in [docs/analysis/COMMERCIALIZATION_AND_APP_STORE_ROADMAP.md](analysis/COMMERCIALIZATION_AND_APP_STORE_ROADMAP.md).

Claims below match what the app ships today: local notes, modular block editing (rich text, interactive checklists, voice notes, photo galleries), folders, tags, pins, archive, search, bulk actions, Recently Deleted, folder PIN, light and dark appearance, optional account sync, account deletion, and an agent that can search, write, organize, remember context, summarize, and use connected apps.

---

## Shared

| Field | Limit | Count | Copy |
| :--- | ---: | ---: | :--- |
| Name | 30 | 5 | `iKeen` |
| Primary category | — | — | Productivity |
| Age | — | — | 13+ (matches privacy policy; complete store questionnaires separately) |
| Copyright | — | — | `© 2026 [seller name on developer account]` |

Privacy policy URL and support URL are required by both consoles. The app already has `/privacy` and `/delete-account` routes. Fill in the public host before submission:

- Privacy policy: `https://[host]/privacy`
- Support / account deletion: `https://[host]/delete-account`

---

## Apple App Store

| Field | Limit | Count | Copy |
| :--- | ---: | ---: | :--- |
| Name | 30 | 5 | `iKeen` |
| Subtitle | 30 | 26 | `Offline notes, optional AI` |
| Promotional text | 170 | 148 | `iKeen keeps notes on your device. Organize them in folders, pin what matters, and ask the agent to search, draft, or tidy a note when you want help.` |
| Keywords | 100 | 97 | `folders,markdown,tags,sync,notebook,journal,archive,writing,organize,search,pin,local,draft,ideas` |

Keywords are comma-separated with no spaces. They do not repeat name or subtitle words (`ikeen`, `offline`, `notes`, `optional`, `ai`).

### Description (limit 4000, count 1671)

```
iKeen is a notes app that works on your device. Write and organize without an account. Sign in when you want notes to sync across devices. Ask the agent when you want help with what you already wrote.

Write
Create and edit notes with modular blocks: rich Markdown text, interactive checklists, voice memos, and photo attachments. Add tags, pin important notes, and archive finished items. Search titles and note content. Select several notes at once to move, pin, archive, or delete them. Deleted notes stay in Recently Deleted until you restore or purge them. You can lock private folders with a PIN.

Organize
Keep notes in folders or leave them unorganized. Switch between a grid and a list. Use a light or dark appearance. Access recent notes instantly with the sliding drawer.

Ask iKeen
The agent can search your notes, create and update them, pin or archive them, and file them into folders. It can remember useful context from your conversation and summarize what you have collected. When web research is available, it can search the web and read public pages. You can connect email and other apps from chat, then ask the agent to use them and save the result as a note.

Your notes
Notes, folders, tags, and settings stay on the device. They are sent to iKeen only if you sign in and sync, or if you use the agent on that content. Agent prompts and the notes the agent reads are processed by the model provider so it can reply. Connected-app data is used only when you authorize that app and ask the agent to use it. iKeen does not show ads, and does not ask for contacts or location.

iKeen is for people 13 and older. The agent can be wrong. Check anything important before you rely on it.
```

### What's New in Version 2.10.0

```
- Expo SDK 58 & React Native 0.88: upgraded the core engine to React 19.3, Expo Modules v2, and Reanimated 4.7 for snappier native performance and smoother scrolling.
- Modernized Navigation Core: upgraded to Expo Router v58 with stable native iOS tabs, stricter navigation safety, and improved note editor back-navigation protection.
- Crisper Android Tab Bar: switched Android bottom tab icons to instant-rendering vector icons matching the rest of the app.
```

### What's New in Version 2.9.5

```
- Scheduled Tasks & Briefings: create daily, weekly, monthly, or one-off AI tasks with suggested starters, native edit sheets, and push notifications.
- Dedicated Updates Feed & Run Reader: read completed schedule outputs in a distraction-free markdown reader with native search, unread/failed filters, infinite scroll, and one-tap Follow Up.
- Interactive Clarifying Questions: Keen AI asks concise single- and multi-select questions in a native bottom sheet before finalizing schedules or ambiguous requests.
- Refined Agent Drawer & Chat Routing: faster dedicated conversation routes, Top 5 Recent Updates with unread indicators, tighter sidebar typography, and message timestamps.
```

### What's New in Version 2.9.0
```
What's new in iKeen 2.9:
• Multimodal AI Chat: Attach photos, PDFs, text/CSV/Markdown files, or record inline voice messages right inside Keen AI chat with instant playback and image previews.
• Cleaner Agent Steps & In-App Links: Follow concise collapsible reasoning steps with 1-tap inline links to created notes, folders, and reminders.
• Smarter Note Guardrails: Keen AI now answers directly in chat and asks before creating notes on its own.
• Chat Files in Media Library: Browse and filter images, documents, and voice notes shared in chat in the new Chat tab.
• Android Photo Picker: Updated photo selection on Android 13+ to use the zero-permission system Photo Picker.
```

### What's New in Version 2.8.9
```
What's new in iKeen 2.8.9:
• Biometric Folder Lock: Unlock protected folders and notes instantly with biometrics or device passcode — with zero content flash before unlocking.
• Native Headers & Cleaner Editor Bar: Upgraded screens across the app to crisp native platform headers with borderless actions.
• Rock-Solid Markdown Editing: Fixed paste, heading, and Undo/Redo cursor glitches, added H1–H4 heading options, and fixed note folder updates sticking reliably.
• Multi-Reminders & Faster Library Filters: Add multiple reminders to any note and browse your Media Library with faster server-side filter counts.
• Polish & Fixes: Improved Share Target layout, refreshed Feedback screen with custom artwork, and smoother sheets, drawer, and light-mode menus.
```

### What's New in Version 2.8.0
```
What's new in iKeen 2.8:
• Media Library Vault: Explore all note media and AI-generated images in Notes and Generated tabs with date sections, dynamic filters, video thumbnails, file details, and a pinch-to-zoom swipeable lightbox.
• Custom App & Note Backgrounds: Personalize your workspace or individual notes with 12 color presets, adjustable intensity, or custom photos — synced across devices and visible on note cards.
• Lag-Free Markdown Editor: Rebuilt text editing for smooth typing on long notes with native formatting controls and Undo/Redo.
• Native Dynamic Sheets & Feature Guides: Sleek native bottom sheets that size to content, plus non-blocking feature guides for Library, Backgrounds, Keen AI, and Scratchpad.
• Faster Sync & Navigation: Pre-flight sync status checks, smoother screen transitions, and morphing folder filters.
```

### What's New in Version 2.7.0
```
What's new in iKeen 2.7:
• In-App Feedback: Share quick ratings, tags, and ideas right from the Drawer or Profile inside a sleek native sheet — signed in or anonymously.
• Redesigned Home Greeting: Refined editorial header with a time-of-day icon and cleaner spacing.
• Custom Scratchpad Icon: New lined-notepad icon in the bottom tab bar for instant recognition.
• Polished Quick-Create Menu: Stronger dimmed overlay with right-aligned, icon-first highlighted pills and smooth animations.
```

### What's New in Version 2.6.1
```
What's new in iKeen 2.6.1:
• Unified Quick-Create Menu: Quick actions (New Note, Checklist, Audio, Photo, New Folder, and AI Chat) now live together in the bottom "+" menu for a cleaner Home screen.
• Instant Voice Notes: Tapping Audio opens the voice recorder directly and saves your recording into a new Voice Note.
• Native Share Sheet Controls: Upgraded Share Intent toggles to native switches.
• Faster Updates: Enabled over-the-air (OTA) updates so future fixes arrive faster.
```

### What's New in Version 2.6.0
```
What's new in iKeen 2.6:
• Rich Image Notifications: Local reminders and AI push notifications now display your note's photos right in the notification.
• Interval Reminder Fix: Interval reminders now reliably fire starting from the 1st interval with accurate previews.
• Quick Actions & Scratchpad Shortcut: Long-press the app icon to jump straight into New Note, Scratchpad, Ask iKeen, or Reminders, plus a 1-tap Scratchpad button.
• Modern Share Sheet: Cleaner tabless share screen showing Scratchpad first, searchable notes, and a quick Create New Note toggle — now powered by first-party Expo Sharing.
• Smart Media Detection: Photos and audio picked from your files or shared from other apps display natively as photos and audio.
• Forgot Password & Modal Sign-In: Reset your password with a 6-digit email code inside sleek native bottom-sheet auth modals.
• Smoother Checklists & Navigation: Fixed multi-line checklist item overlap and refined onboarding navigation straight to Home.
```

### What's New in Version 2.4.0
```
What's new in iKeen 2.4:
• Note History Revert: Review every note and block change in a clean diff, then restore single fields or revert everything with one tap.
• Readable Diffs: Line-by-line text changes, checklist item changes, tag pills, and media summaries.
• Share Anything: iKeen now appears in your share sheet for images, videos, and files, including multiple items at once.
• Reliable Sharing: Sharing to iKeen several times in a row always opens the share sheet.
• Custom Reminder Titles: Name your reminders when creating, editing, or scheduling them in bulk.
• Faster Live Sync: Fixed realtime updates so changes from your other devices arrive instantly.
```

### What's New in Version 2.3.0
```
What's new in iKeen 2.3:
• External Share Target: Receive shared text, web links, images, and files directly from other apps into iKeen notes with seamless preview and note search.
• Custom Block Ingestion: Granular choice to create dedicated separate text/media blocks or append directly into existing note content.
• Enhanced Sync Outbox: Full desktop parity ledger with interactive status filtering (Pending, In Flight, Failed, Success) and mutation payload inspection.
• Offline Resilience: Network errors and timeouts no longer mark outbox tasks failed; automatic retry and clear controls.
• Agility in View Mode: Capture photos, record voice notes, attach files, append checklist items, and manage tags directly from the floating toolbar without opening the keyboard.
```

### What's New in Version 2.2.0
```
What's new in iKeen 2.2:
• Scratchpad Workspace: A dedicated quick-capture space for rapid idea dumping, draft outlines, and interactive checklists that syncs across devices without cluttering your main notes feed.
• Enhanced Note Reminders: Overdue reminder detection with prominent visual states and immediate revalidation.
• Editor Reminder Pills: View and manage scheduled note reminders directly at the bottom of the editor canvas.
• Cold-Start Deep Linking: Tapping a delivered reminder notification jumps directly to your note even if the app was closed.
• Stability & Performance: Hardened cloud sync with automatic background lifecycle saving and multi-tenant security isolation.
```

### What's New in Version 2.1.0
```
What's new in iKeen 2.1:
• Note Reminders: Schedule alerts and recurring reminders directly from notes, cards, and bulk actions.
• Server Push Notifications: Instant alerts when the AI Agent or tools create notes and schedule reminders.
• Interactive Reminder Chips: 1-tap circular completion button on note cards and a dedicated Reminders view.
• AI Chat Stream Fidelity: Real-time tool execution spinners, reliable actions, and schema error resilience.
• Account Privacy: Transparent in-app account and data deletion request directly in Profile settings.
```

---

## Google Play

| Field | Limit | Count | Copy |
| :--- | ---: | ---: | :--- |
| Name | 30 | 5 | `iKeen` |
| Short description | 80 | 72 | `Notes that stay on your device. Folders, tags, and an optional AI agent.` |

### Full description (limit 4000)
Use the same body as the Apple description so the two listings do not drift.

### What's New in Version 2.8.0
```
What's new in iKeen 2.8:
• Media Library Vault: Explore all note media and AI-generated images in Notes and Generated tabs with date sections, dynamic filters, video thumbnails, file details, and a pinch-to-zoom swipeable lightbox.
• Custom App & Note Backgrounds: Personalize your workspace or individual notes with 12 color presets, adjustable intensity, or custom photos — synced across devices and visible on note cards.
• Lag-Free Markdown Editor: Rebuilt text editing for smooth typing on long notes with native formatting controls and Undo/Redo.
• Native Dynamic Sheets & Feature Guides: Sleek native bottom sheets that size to content, plus non-blocking feature guides for Library, Backgrounds, Keen AI, and Scratchpad.
• Faster Sync & Navigation: Pre-flight sync status checks, smoother screen transitions, and morphing folder filters.
```

### What's New in Version 2.6.0
```
What's new in iKeen 2.6:
• Rich Image Notifications: Local reminders and AI push notifications now display your note's photos right in the notification.
• Interval Reminder Fix: Interval reminders now reliably fire starting from the 1st interval with accurate previews.
• Quick Actions & Scratchpad Shortcut: Long-press the app icon to jump straight into New Note, Scratchpad, Ask iKeen, or Reminders, plus a 1-tap Scratchpad button.
• Modern Share Sheet: Cleaner tabless share screen showing Scratchpad first, searchable notes, and a quick Create New Note toggle — now powered by first-party Expo Sharing.
• Smart Media Detection: Photos and audio picked from your files or shared from other apps display natively as photos and audio.
• Forgot Password & Modal Sign-In: Reset your password with a 6-digit email code inside sleek native bottom-sheet auth modals.
• Smoother Checklists & Navigation: Fixed multi-line checklist item overlap and refined onboarding navigation straight to Home.
```

### What's New in Version 2.4.0
```
What's new in iKeen 2.4:
• Note History Revert: Review every note and block change in a clean diff, then restore single fields or revert everything with one tap.
• Readable Diffs: Line-by-line text changes, checklist item changes, tag pills, and media summaries.
• Share Anything: iKeen now appears in your share sheet for images, videos, and files, including multiple items at once.
• Reliable Sharing: Sharing to iKeen several times in a row always opens the share sheet.
• Custom Reminder Titles: Name your reminders when creating, editing, or scheduling them in bulk.
• Faster Live Sync: Fixed realtime updates so changes from your other devices arrive instantly.
```

### What's New in Version 2.3.0
```
What's new in iKeen 2.3:
• External Share Target: Receive shared text, web links, images, and files directly from other apps into iKeen notes with seamless preview and note search.
• Custom Block Ingestion: Granular choice to create dedicated separate text/media blocks or append directly into existing note content.
• Enhanced Sync Outbox: Full desktop parity ledger with interactive status filtering (Pending, In Flight, Failed, Success) and mutation payload inspection.
• Offline Resilience: Network errors and timeouts no longer mark outbox tasks failed; automatic retry and clear controls.
• Agility in View Mode: Capture photos, record voice notes, attach files, append checklist items, and manage tags directly from the floating toolbar without opening the keyboard.
```

### What's New in Version 2.2.0
```
What's new in iKeen 2.2:
• Scratchpad Workspace: A dedicated quick-capture space for rapid idea dumping, draft outlines, and interactive checklists that syncs across devices without cluttering your main notes feed.
• Enhanced Note Reminders: Overdue reminder detection with prominent visual states and immediate revalidation.
• Editor Reminder Pills: View and manage scheduled note reminders directly at the bottom of the editor canvas.
• Cold-Start Deep Linking: Tapping a delivered reminder notification jumps directly to your note even if the app was closed.
• Stability & Performance: Hardened cloud sync with automatic background lifecycle saving and multi-tenant security isolation.
```

### What's New in Version 2.1.0
```
What's new in iKeen 2.1:
• Note Reminders: Schedule alerts and recurring reminders directly from notes, cards, and bulk actions.
• Server Push Notifications: Instant alerts when the AI Agent or tools create notes and schedule reminders.
• Interactive Reminder Chips: 1-tap circular completion button on note cards and a dedicated Reminders view.
• AI Chat Stream Fidelity: Real-time tool execution spinners, reliable actions, and schema error resilience.
• Account Privacy: Transparent in-app account and data deletion request directly in Profile settings.
```

---

## Character check

Recount after any edit, including spaces and line breaks, before pasting into App Store Connect or Play Console.

| Field | Limit | Current |
| :--- | ---: | ---: |
| Name | 30 | 5 |
| Apple subtitle | 30 | 26 |
| Apple promotional text | 170 | 148 |
| Apple keywords | 100 | 97 |
| Google short description | 80 | 72 |
| Full description (both) | 4000 | 1680 |
