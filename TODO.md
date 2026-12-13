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

## Sync Future Enhancements

- [ ] Review simultaneous multi-device offline edits on the exact same block/title (currently Last-Push-Wins via server-authoritative `updatedAt`, while edits to different blocks already auto-merge): evaluate base-`version` conflict copy preservation vs. separate `syncedAt` / `sync_changes` watermark if simultaneous offline editing becomes a primary use case.
- [ ] Push Retry Backoff: Evaluate implementing an automated exponential backoff timer (`pushBackoffUntil` with `setTimeout` auto-retry) for mobile/desktop push cycles on repeated transient network failures, balanced against reactive lifecycle triggers (app foregrounding and network reconnect).
- [ ] E2E Sync Stress Test: simulate 500+ mutations across 3 devices with clock skew; verify convergence.

---

## Add Background Image

- [ ] Add a setting for a custom background image app-wide and optionally per note.

---

## Features

- [ ] Gallery Nav Link on Agent sidebar when gallery feature is implemented.