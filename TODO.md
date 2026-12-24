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

- [ ] Add server-side query filters and a lightweight summary endpoint on MediaDock, and remove the fallback filter in `apps/api/src/modules/media/media.service.ts` once live:
  - `GET /api/v1/media/user/:id?page=1&limit=30&folder=ikeen/:id/generated&type=image&tags=tag1,tag2`
    - `folder`: filter by folder prefix (`ikeen/<userId>/generated`, `ikeen/<userId>/notes`, `ikeen/<userId>/backgrounds`)
    - `type`: filter by media kind (`image`, `video`, `audio`, `document`, `other`) via MIME prefix
    - `tags`: comma-separated tag filter matching asset metadata tags (also accept `tags` on `POST /api/v1/upload`)
    - `limit`: page size cap (`1–100`, default `30`)
  - `GET /api/v1/media/user/:id/summary` (optional `?folder=`): return total counts per kind (`image`, `video`, `audio`, `document`, `other`) so Library filter tabs reflect all pages without client-side scanning.

---

## Feature Guide Sheet — Candidate Placements & Cross-Platform Parity

- [ ] Add additional standalone `FeatureGuideContent` entries & info triggers via `useFeatureSheet().presentGuide(...)`:
  - **Offline-First Sync explainer**: Subtle info icon on Profile Sync section explaining local-first SQLite storage, automatic background outbox sync, and multi-device conflict safety.
  - **Note Locking & Privacy explainer**: Shown from note lock / privacy info explaining PIN/biometric protection and how locked notes stay hidden.
  - **Public Note Sharing explainer**: Subtle info trigger in the Share Note sheet explaining read-only public links, revocation, and slug behavior.
  - **Version History explainer**: Subtle info trigger in Note History header explaining snapshot retention and safe restore.
- [ ] Adopt `<FeatureSheetHost />` + `useFeatureSheet()` on **Web** (`apps/web`, shadcn `Drawer`/`Dialog`) and **Desktop** (`apps/desktop`, shadcn `Dialog`) using the shared `FeatureGuideContent` contract in `@repo/types`.

---

Future Docs for Reference

https://docs.expo.dev/preview/simulators/get-started/?utm_source=eas-cli&utm_medium=cli&utm_campaign=simulators-launch


---

Learn about this skill if valid then install it

mkdir -p .claude/skills/design-loop && curl -fsSL https://raw.githubusercontent.com/ItsssssJack/design-loop/main/.claude/skills/design-loop/SKILL.md -o .claude/skills/design-loop/SKILL.md

---

#################################

- App icon


#######


- Add zero opacity options to background
- change document filter tab to Docs

- abbn90npn8/image/upload/ikeen/6a4f4cf0-53d0-4dd7-9808-855c10e16c68/generated/01m6990wwh3fy7tsvf8py4jzcg.png

- mediadock.leslychuo.me/api/v1/media/user/77faf347-0e11-4c67-9c5b-6c1deac7ee80

- what ensures all uploads use the ikeen/id/folder setup
- when uploading, set the tags

- close btn in features sheet

- add media sheet full screen issue


[32m[Nest] 8  - [39m12/17/2026, 8:04:40 AM [32m    LOG[39m [38;5;3m[HTTP] [39m[32mGET /api/v1/media/user?page=1&folder=generated 200 +452ms - 127.0.0.1[39m

{"extension":"png","folder":"ikeen\/6a4f4cf0-53d0-4dd7-9808-855c10e16c68\/generated","resource_type":"image"}


### Ikeen Web

- ikeen web, redirect when the user freshly visits the / to /app only if the user is authenticated and add download link to the /app sidebar

---

- subtle animations

---

- Native Background Reminder Notifications (TODO.md): Ensure reminders are well scheduled on sync

- Sort the notes header folder chips by count so that those without notes should filter to the end


####


"vercel-build": "prisma generate && prisma migrate deploy" create a workflow

ponytail, codereview, claude-meme, obsidian skill, superpowers