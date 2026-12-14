## Markdown Renderer

- https://github.com/software-mansion/enriched-markdown
- https://github.com/Expensify/react-native-live-markdown
- Expo UI: https://github.com/SchroederNathan/expo-ui-examples/blob/main/src/examples/rich-text-editor/index.tsx?trk=public_post_comment-text

- [ ] Fix `EnrichedMarkdownTextInput` stripping markdown snippets (e.g., codeblocks converted to plain text) when editing; `MarkdownEditor` currently uses `TextInput` until a finite rich-text/markdown editor solution is finalized.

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

## MediaDock / Library API

- [ ] Add a lightweight media summary & server-side type filter on MediaDock (`GET /media/user/:id/summary` returning counts per kind: `image`, `video`, `audio`, `document`, `other`, plus `?type=` query filtering on `GET /media/user/:id`), and proxy it through `apps/api` so Library filter tabs reflect all pages without scanning client-side.