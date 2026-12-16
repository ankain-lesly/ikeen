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