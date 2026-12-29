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
                   "/": "/share/*",
                   "comment": "Open shared iKeen notes in the native iOS app"
                 },
                 {
                   "/": "/s/*",
                   "comment": "Open legacy shared iKeen note links in the native iOS app"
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

Future Docs for Reference

https://docs.expo.dev/preview/simulators/get-started/?utm_source=eas-cli&utm_medium=cli&utm_campaign=simulators-launch

---

#################################

- Design App icon

---

## Expo SDK 58 / Expo Router 58 Upgrade Notes (Transparent Headers & `Stack.Toolbar`)

- [ ] Re-evaluate Android `headerRight` workarounds when upgrading `apps/mobile` from Expo SDK 57 (RN 0.86) → **Expo SDK 58 / Expo Router 58** (RN 0.88):
  - **What is improved / stabilized in SDK 58:**
    - `Stack.Toolbar` graduated from `@experimental` to **stable** on iOS and Android, with `buttonContainerColor` added alongside `tintColor` for `headerTransparent: true` screens.
    - `expo-router/native-tabs` graduated to **stable** (replacing `expo-router/unstable-native-tabs`).
    - iOS 26 native header defaults: `headerTransparent` now defaults to `{ ios: true, android: false, web: false }` (requires auditing `SafeAreaView` vs `contentInsetAdjustmentBehavior="automatic"` on iOS), and `headerUserInterfaceStyle` is added (iOS-only).
    - Smaller Hermes + asset bundles reported (~33% reduction in Expo Router 58).
  - **What is STILL open upstream on Android even in SDK 58:**
    - `expo/expo#55172` (Dec 2026, SDK 58): Android `Stack.Toolbar.Button` detached `ComposeView` issues on header transitions.
    - `expo/expo#51316` (still open on `main`): Android `Stack.Toolbar` 48dp Compose `IconButton` adds a 12dp alignment offset inside `react-native-screens`'s 16dp header inset compared to native back/action buttons.
    - Because Android `Stack.Toolbar` still bridges through `@expo/ui` Jetpack Compose `<Host matchContents>` into `headerRight`, keep the platform split (`Stack.Toolbar` on iOS, `headerRight` + Lucide `<Pressable>` on Android) until upstream Android Compose header bugs are verified fixed on-device.