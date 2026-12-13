## Markdown Renderer

- https://github.com/software-mansion/enriched-markdown
- https://github.com/Expensify/react-native-live-markdown
- Expo UI: https://github.com/SchroederNathan/expo-ui-examples/blob/main/src/examples/rich-text-editor/index.tsx?trk=public_post_comment-text

- [ ] Fix `EnrichedMarkdownTextInput` stripping markdown snippets (e.g., codeblocks converted to plain text) when editing; `MarkdownEditor` currently uses `TextInput` until a finite rich-text/markdown editor solution is finalized.

---

## Desktop Reminders Notification Scheduler

- [ ] Implement native background notification scheduling for Desktop (Tauri v2). Replace client-side setInterval polling with a robust OS-level mechanism: either a Rust background thread / system tray daemon in Tauri or server-side push notification dispatch when reminders reach `dueAt` while the window is closed or unfocused.

---

## iOS Universal Links (`apple-app-site-association`)

- [ ] Configure Apple App Site Association when ready to ship iOS builds (Android App Links are already configured via `apps/web/public/.well-known/assetlinks.json`, and `apps/mobile/app.json` already declares `"associatedDomains": ["applinks:ikeen.leslychuo.me"]`).
  - **How to set it up:**
    1. Find your 10-character **Apple Team ID** in [Apple Developer Portal](https://developer.apple.com/account) → **Membership details** → **Team ID**.
    2. Create a static file at `apps/web/public/.well-known/apple-app-site-association` (no `.json` extension):
       ```json
       {
         "applinks": {
           "details": [
             {
               "appIDs": ["<APPLE_TEAM_ID>.com.techforgelee.ikeen"],
               "components": [
                 {
                   "/": "/s/*",
                   "comment": "Open shared iKeen notes in the native iOS app"
                 }
               ]
             }
           ]
         }
       }
       ```
    3. Add a `headers()` rule in `apps/web/next.config.ts` so `/.well-known/apple-app-site-association` is served with `Content-Type: application/json` (required by Apple since the filename has no `.json` extension):
       ```ts
       async headers() {
         return [
           {
             source: "/.well-known/apple-app-site-association",
             headers: [{ key: "Content-Type", value: "application/json" }],
           },
         ];
       }
       ```
    4. Deploy Web and verify:
       - `curl -I https://ikeen.leslychuo.me/.well-known/apple-app-site-association` returns `200 OK` and `content-type: application/json` (no redirects).
       - Enable **Associated Domains** capability on the App ID (`com.techforgelee.ikeen`) in Apple Developer Portal before building the iOS release.

---

## Sync Future Enhancements & Schema Review

- [ ] Review/remove deprecated `sync_logs` table and `SyncEntity` enum in a future schema iteration (runtime usages removed; table preserved for now).
- [ ] Review simultaneous multi-device offline edits on the exact same block/title (currently Last-Push-Wins via server-authoritative `updatedAt`, while edits to different blocks already auto-merge): evaluate base-`version` conflict copy preservation vs. separate `syncedAt` / `sync_changes` watermark if simultaneous offline editing becomes a primary use case.
- [ ] Evaluate emitting Ably `sync:invalidate` on Web REST mutations (`NotesService` / `FoldersService`) if live Web → Mobile/Desktop mirroring is needed (verify Web editor autosave debouncing first to avoid Ably spam).
- [ ] Push Retry Backoff: Evaluate implementing an automated exponential backoff timer (`pushBackoffUntil` with `setTimeout` auto-retry) for mobile/desktop push cycles on repeated transient network failures, balanced against reactive lifecycle triggers (app foregrounding and network reconnect).

---

## Add Background Image

- Add a setting background image to the notes app and optionally for each note setup

---

## Features

- Gallery Nav Link On Agent sidebar when gallery feature is implemented

---

For the code present, we get this error:
```
Error: Calling setState synchronously within an effect can trigger cascading renders

Effects are intended to synchronize state between React and external systems such as manually updating the DOM, state management libraries, or other platform APIs. In general, the body of an effect should do one or both of the following:
* Update external systems with the latest state from React.
* Subscribe for updates from some external system, calling setState in a callback function when external state changes.

Calling setState synchronously within an effect body causes cascading renders that can hurt performance, and is not recommended. (https://react.dev/learn/you-might-not-need-an-effect).

C:\Users\Dev Lee\Documents\@DevLee\mobile\ikeen\apps\mobile\src\app\agent\index.tsx:280:12
  278 |
  279 |     if (paramConversationId !== session.id && token) {
> 280 |       void handleSelectConversation(paramConversationId);
      |            ^^^^^^^^^^^^^^^^^^^^^^^^ Avoid calling setState() directly within an effect
  281 |     }
  282 |   }, [
  283 |     handleNewChat,
```
Fix it, verify, and then give a concise explanation. @ikeen/apps/mobile/src/app/agent/index.tsx:279-282 


---

## Desktop

Currently I cant tell of the desktop app uses the prod or dev backend. Implement the health enpoint that updates a label on the sidebar bottom that shows a lable this label indicator should come from the api health check endpoint. The desktop app

---

🔧 Recommended Follow-Ups (Post-Merge)

1. Add hasMore to SyncPushResponse — for symmetry and future-proofing large outbox flushes.
2. Instrument Metrics — log sync.push.duration, sync.pull.pages, outbox.size, rejected.count to observability for anomaly detection.
3. E2E Sync Stress Test — simulate 500+ mutations across 3 devices with clock skew; verify convergence.
4. Consider SyncLog Hard Drop — once audit requirement is confirmed removed, drop table + enum in a follow-up migration.

- Proper syn errors and error codes from server to reconcile for sync failures


(Bonus gap verified in code): Web REST mutations in NotesService / FoldersService also never call ablyService.publishInvalidation(), so Mobile/Desktop don't get realtime pushes after Web edits.

- Ensure to properly format the audit log for sync


- Remove this: Keep only from the true source item.mutationId => mutationId: item.mutationId || `mob-${item.entity}:${item.action}:${item.id}`,


- Ensure a trackChanges() only records change property with data `const changes = this.auditService.trackChanges()`
---





########################

## Review and cleanup excess code in the new notes history and version review components. Renew code diff to about 40% commit message used "feat(audit): add includeBlocks parameter for enhanced log retrieval..." reference the hash to inspect code changes

  <!-- Initial -->
  modified:   apps/mobile/src/components/notes/note-editor.tsx
  apps/mobile/src/app/notes/[id]/history.tsx
  apps/mobile/src/app/notes/[id]/history/
  apps/mobile/src/components/notes/history/
  apps/mobile/src/lib/api/note-history.api.ts
  
  <!-- New Update -->
  modified:   apps/api/src/modules/audit/audit.controller.ts
  modified:   apps/api/src/modules/audit/audit.service.spec.ts
  modified:   apps/api/src/modules/audit/audit.service.ts
  modified:   apps/mobile/src/app/notes/[id]/history.tsx
  modified:   apps/mobile/src/app/notes/[id]/history/[version].tsx
  modified:   apps/mobile/src/components/notes/history/DiffFieldCard.tsx
  modified:   apps/mobile/src/components/notes/history/DiffView.tsx
  modified:   apps/mobile/src/lib/api/notes.api.ts
  new file:   apps/mobile/src/lib/queries/note-history-revert.ts
  modified:   packages/types/src/audit.ts