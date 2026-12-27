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
  - Verify if uploading a media upload tags as well
  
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

- Design App icon

- add media sheet full screen issue
- **Automatic Text Formatting**:L Text formatting has break again. Bold italic etc not longer work they rather try to format at the end of the content not on the selected text.
- Files can only be shared not opened\
- Folder lock: Any password works after locking
- Analyze the note-editor and block container in the mobile app for the following
  - Instead of scrollview, we wrap it in a flatlist, user the flatlist list header for the note title, tags, and content, use block for list items
  - Footer for the reminder sections
### Ikeen Web

- ikeen web, redirect when the user freshly visits the / to /app only if the user is authenticated and add download link to the /app sidebar

---

- subtle animations experience on the new web marketing/lading page components

---

- Native Background Reminder Notifications (TODO.md): Ensure reminders are well scheduled on sync. Change the tool to receive an array instead of a single tool call. ISSUE (**Recurring multi-reminder failure**: Ensure multi-reminder requests execute distinct timestamps rather than a single invocation to prevent silent omission of secondary reminders)

- Sort the notes header folder chips by count so that those without notes should filter to the end


####

---

change sharing links from /s/:id to /share/:id keep legacy
- create a registry to reset storage keys for debuggin only available in dev, add the screen to app profile
- feedback sheets. Make it optional first. Start with a message on help us improve..... when opt in before show the start process

---

For the following issues, Firstly identify whey using the default lint and check-types command does not render the error. Don not fix until the lints and check-types now show this errors. Find out why linting does not find the errors but editor shows them.


For the code present, we get this error:
```
Error: This value cannot be modified

Modifying a value used previously in an effect function or as an effect dependency is not allowed. Consider moving the modification before calling useEffect().

C:\Users\Dev Lee\Documents\@DevLee\mobile\ikeen\apps\mobile\src\components\notes\blocks\media-preview-modal.tsx:569:11
  567 |           scale.value = withTiming(1, { duration: 200 });
  568 |           savedScale.value = 1;
> 569 |           translateX.value = withTiming(0, { duration: 200 });
      |           ^^^^^^^^^^ `translateX` cannot be modified
  570 |           translateY.value = withTiming(0, { duration: 200 });
  571 |           savedTranslateX.value = 0;
  572 |           savedTranslateY.value = 0;
```
Fix it, verify, and then give a concise explanation. @apps/mobile/src/components/notes/blocks/media-preview-modal.tsx:568-571 

NOTE: THe zoom feature works.

---

For the code present, we get this error:
```
Error: Calling setState synchronously within an effect can trigger cascading renders

Effects are intended to synchronize state between React and external systems such as manually updating the DOM, state management libraries, or other platform APIs. In general, the body of an effect should do one or both of the following:
* Update external systems with the latest state from React.
* Subscribe for updates from some external system, calling setState in a callback function when external state changes.

Calling setState synchronously within an effect body causes cascading renders that can hurt performance, and is not recommended. (https://react.dev/learn/you-might-not-need-an-effect).

C:\Users\Dev Lee\Documents\@DevLee\mobile\ikeen\apps\mobile\src\app\library.tsx:372:7
  370 |   useEffect(() => {
  371 |     if (params.scope === "generated" || params.scope === "notes") {
> 372 |       setScope(params.scope);
      |       ^^^^^^^^ Avoid calling setState() directly within an effect
  373 |     }
  374 |   }, [params.scope]);
  375 |
```
Fix it, verify, and then give a concise explanation. @apps/mobile/src/app/library.tsx:371-374 


---

For the code present, we get this error:
```
Error: Cannot access refs during render

React refs are values that are not needed for rendering. Refs should only be accessed outside of render, such as in event handlers or effects. Accessing a ref value (the `current` property) during render can cause your component not to update as expected (https://react.dev/reference/react/useRef).

C:\Users\Dev Lee\Documents\@DevLee\mobile\ikeen\apps\mobile\src\components\notes\note-editor.tsx:190:3
  188 |   const hasContentDraftRef = useRef(false);
  189 |   const hasEditedRef = useRef(hasEdited);
> 190 |   hasEditedRef.current = hasEdited;
      |   ^^^^^^^^^^^^^^^^^^^^ Cannot update ref during render
  191 |
  192 |   useEffect(() => {
  193 |     if (!hasContentDraftRef.current) {
```
Fix it, verify, and then give a concise explanation. @apps/mobile/src/components/notes/note-editor.tsx:189-192 

---

For the code present, we get this error:
```
Error: Calling setState synchronously within an effect can trigger cascading renders

Effects are intended to synchronize state between React and external systems such as manually updating the DOM, state management libraries, or other platform APIs. In general, the body of an effect should do one or both of the following:
* Update external systems with the latest state from React.
* Subscribe for updates from some external system, calling setState in a callback function when external state changes.

Calling setState synchronously within an effect body causes cascading renders that can hurt performance, and is not recommended. (https://react.dev/learn/you-might-not-need-an-effect).

C:\Users\Dev Lee\Documents\@DevLee\mobile\ikeen\apps\mobile\src\components\notes\background-picker-sheet.tsx:64:7
  62 |   useEffect(() => {
  63 |     if (isPresented) {
> 64 |       setActiveTab(deriveTab(value));
     |       ^^^^^^^^^^^^ Avoid calling setState() directly within an effect
  65 |     }
  66 |   }, [isPresented, value]);
  67 |
```
Fix it, verify, and then give a concise explanation. @apps/mobile/src/components/notes/background-picker-sheet.tsx:63-66 