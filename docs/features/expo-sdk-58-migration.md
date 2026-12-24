# Expo SDK 58 Migration Guide (`apps/mobile`)

> **Status:** Production-Ready Migration Specification
> **Target App:** `apps/mobile` (`@repo/mobile`, currently `v2.8.0`)
> **Current Stack:** Expo SDK `57` (`expo@~57.0.21`), React Native `0.86.3`, React `19.2.3`, Expo Router `~57.0.20`
> **Target Stack (Recommended):** Expo SDK `58` (Latest Stable — released October 15, 2026), React Native `0.88`, React `19.3`, Expo Router `~58.x`
> **Forward Horizon:** Expo SDK `59` entered beta on December 16, 2026 (React Native `0.89`, SwiftPM default, Expo Modules 2.0, stable expected early January 2027). **Do not skip SDK 58** — migrate `57 → 58` cleanly first, then plan `58 → 59` once third-party native modules confirm SwiftPM support.

---

## 1. Executive Summary & Why Migrate Now

Upgrading `apps/mobile` from **Expo SDK 57** to **Expo SDK 58** is both a **mandatory platform compliance upgrade** and a **major build/UX win**:

1. **Mandatory Apple App Store Deadline (April 2027):** Starting April 2027, Apple requires all App Store uploads to be built with **Xcode 27 / iOS 27 SDK**, which enforces UIKit's **`UIScene` lifecycle** (`SceneDelegate.swift`) and resizable window support. SDK 57 apps crash at launch when compiled with Xcode 27; SDK 58 handles `SceneDelegate` generation automatically via Continuous Native Generation (CNG).
2. **Faster Android & Native Builds:** SDK 58 ships prebuilt `expo-modules-core` for Android (~2× faster clean debug builds), Android Gradle Plugin (AGP) 9 support (`compileSdk 37`), improved EAS fingerprinting (fewer unnecessary native rebuilds), and an experimental Rust-based Metro transformer.
3. **Unblocks iKeen Product Features:**
   - **Stable `NativeTabs`:** Removes `expo-router/unstable-native-tabs` in `apps/mobile/src/components/app-tabs.ios.tsx`.
   - **Stable `usePreventRemove`:** Explicitly noted as blocked on SDK 58 in `apps/mobile/src/components/notes/notes-grid-container.tsx:362`.
   - **Android Home Screen Widgets & iOS App Intents (Siri / Apple Intelligence):** Enables quick-capture note widgets and Siri voice shortcuts directly into iKeen.
   - **React Native 0.88 + React 19.3:** Includes variable font axis support (`fontVariationSettings`), `ArrayBuffer` in TurboModules (useful for audio/media pipelines), and improved React Native DevTools (WebSocket inspection for Ably).

---

## 2. Validated Codebase Audit (Current State vs. SDK 58)

The following audit was validated directly against `apps/mobile/package.json`, `apps/mobile/app.json`, `apps/mobile/eas.json`, `apps/mobile/metro.config.js`, and `apps/mobile/src/`.

### 2.1 Core Runtime & Tooling Matrix

| Layer | Current (`apps/mobile`) | SDK 58 Target | Notes |
| --- | --- | --- | --- |
| `expo` | `~57.0.21` | `~58.1.x` | Unified SDK major versioning (`~58.x` across all `expo-*` packages) |
| `react-native` | `0.86.3` | `0.88.x` | Bundles RN `0.87` + `0.88` changes; Strict TypeScript API is default |
| `react` / `react-dom` | `19.2.3` | `19.3.x` | Update `@types/react` to `~19.3.x`; keep aligned across monorepo if hoisted |
| `expo-router` | `~57.0.20` | `~58.x` | Deterministic route keys, deferred dispatch, pruned React Navigation internals |
| `babel-preset-expo` | `^57.0.12` | `~58.x` | Must match SDK 58 |
| `eslint-config-expo` | `~57.0.2` | `~58.x` | Must match SDK 58 |
| `react-native-reanimated` | `4.5.5` | `4.7.x` | Check paired `react-native-worklets` (`0.10.1` → `0.13.x`) |
| `react-native-gesture-handler` | `~2.32.0` | `~3.x` (verify via `expo install --fix`) | Audit `Gesture.Pan()` / `Gesture.Tap()` usages |
| `react-native-screens` | `~4.26.0` | Managed by `expo install --fix` | Critical for iOS 27 `SceneDelegate` + opaque Stack background invariant |
| `react-native-safe-area-context` | `~5.7.0` | Managed by `expo install --fix` | Dynamic window resizing on iOS 27 |
| Node.js (`eas.json`) | `22.23.1` | `>= 22.13` / `24.3+` | **Already compliant** (`22.23.1` meets SDK 58 minimum) |
| Bun (`eas.json` / root) | `1.3.6` | `1.3.6` | Keep pinned; verify `trustedDependencies` for native postinstalls |
| New Architecture | Always On | Always On | Mandatory since SDK 55; Hermes v1 is default since SDK 56 |

### 2.2 Third-Party Native & Styling Dependencies to Audit

Packages outside Expo's managed version map do **not** update automatically with `npx expo install --fix`. Verify each against React `19.3`, RN `0.88`, AGP `9`, and iOS `27`:

| Package | Current Version | Risk Level | Action Required |
| --- | --- | --- | --- |
| `uniwind` | `^1.12.0` | Medium | Verify peer compatibility with RN `0.88` & Tailwind `4.3.3`; test `withUniwindConfig` in `metro.config.js` |
| `react-native-enriched-markdown` | `^1.1.0` | High | Native markdown renderer — check for AGP 9 `BuildConfig` & iOS 27 TurboModule compatibility |
| `react-native-notify-kit` | `^10.10.3` | High | Config plugin in `app.json` — verify it does not patch legacy `AppDelegate` lines moved to `SceneDelegate` |
| `react-native-keyboard-controller` | `1.21.9` | Medium | Used in `ChatInputBar` / `KeyboardGradualAnimation`; bump to latest RN `0.88`-compatible release |
| `react-native-reorderable-list` | `^0.18.1` | Medium | Depends on Reanimated + Gesture Handler; verify against Reanimated `4.7` / RNGH update |
| `expo-sharing` | `~57.0.24` | Medium | Generates an iOS Share Extension (`group.com.techforgelee.ikeen`) — verify extension deployment target is iOS 15+ under Xcode 27 |
| `expo-quick-actions` | `^6.0.2` | Medium | Verify `SceneDelegate` shortcut item forwarding on iOS 27 cold launch |
| `@shopify/flash-list` | `2.0.2` | Low | Pure JS/Fabric-compatible; verify peer deps against React `19.3` |
| `drizzle-orm` + `expo-sqlite` | `^0.45.2` / `~57.0.3` | Low | SDK 58 removes `libSQL` (`syncLibSQL`) from `expo-sqlite` — iKeen does **not** use libSQL (verified clean) |
| `ai` / `@ai-sdk/react` | `^7.0.107` / `^4.0.110` | Low | Pure JS; uses `expo/fetch` in `apps/mobile/src/app/agent/index.tsx` |

### 2.3 Exact Codebase Hotspots Found in `apps/mobile/src/`

Our static scan identified **5 concrete code locations** that require attention during the upgrade:

1. **Stable Native Tabs Import (`apps/mobile/src/components/app-tabs.ios.tsx:1`)**
   - **Current:** `import { NativeTabs } from "expo-router/unstable-native-tabs";`
   - **SDK 58 Fix:** Change to `import { NativeTabs } from "expo-router/native-tabs";`

2. **Deep Internal Expo Router Import (`apps/mobile/src/app/agent/index.tsx:14`)**
   - **Current:** `import { DrawerActions } from "expo-router/build/react-navigation";`
   - **Risk:** SDK 58 prunes forked React Navigation internals and enforces package `exports` maps. Deep `/build/*` imports will fail Metro resolution or TypeScript checks.
   - **SDK 58 Fix:** Replace with the public drawer navigation hook/action from `expo-router` or `@react-navigation/drawer` / `navigation.openDrawer()` (typed via `DrawerNavigationProp`). Audit all other `expo-router/build/` imports across `apps/mobile/src/`.

3. **Foreground Notification Default Change (`apps/mobile/src/lib/services/notification.service.ts:28`)**
   - **Current:** Calls `Notifications.setNotificationHandler({ ... })`.
   - **SDK 58 Change:** `expo-notifications` now displays foreground notifications by default unless the handler explicitly suppresses them. Audit the handler return fields (`shouldShowBanner`, `shouldShowList`, `shouldPlaySound`, `shouldSetBadge`) to avoid duplicate in-app toast + OS banner alerts.

4. **Gesture Handler Usages (Audit for RNGH 3)**
   - Found `Gesture.Pan()` / `Gesture.Tap()` builder calls in:
     - `apps/mobile/src/hooks/use-double-tap.ts` (lines 11–12)
     - `apps/mobile/src/components/notes/blocks/media-preview-modal.tsx` (lines 543, 562, 592)
     - `apps/mobile/src/components/notes/blocks/list-item-row.tsx` (line 90)
   - **Action:** If `expo install --fix` upgrades `react-native-gesture-handler` to v3, migrate builder chains to the v3 hooks API (`usePanGesture`, `useTapGesture`, etc.) or confirm v2 compatibility layer behavior on a real device.

5. **Unblocked Feature (`apps/mobile/src/components/notes/notes-grid-container.tsx:362`)**
   - Existing comment: `// Optionally, usePreventRemove -> Available Only on Expo SDK 58`
   - **Opportunity:** After upgrading, `usePreventRemove` from `expo-router` is available to guard unsaved edits / multi-select exits cleanly.

### 2.4 Breaking Changes Checklist (Verified Against Repo)

| SDK 58 / RN 0.87–0.88 Change | Impact on `apps/mobile` | Status / Action |
| --- | --- | --- |
| **Strict TypeScript API (RN 0.87+ default)** | Deep `react-native/Libraries/*` imports error; component refs must use instance types (`ViewInstance`, `TextInputInstance`). | Run `bun --filter=@repo/mobile run check-types` immediately after install; fix ref types. |
| **Removed RN APIs** (`InteractionManager`, `Touchable` root export, `NativeMethods`, `Modal.animated`, deprecated `StatusBar` props) | Static scan found **0 hits** for `InteractionManager`, `translucent`, `networkActivityIndicatorVisible`. | Re-verify after upgrade for `Touchable` / `Modal animated` props in third-party wrappers. |
| **iOS 27 `UIScene` Lifecycle & Resizable Windows** | `npx expo prebuild --clean` generates `SceneDelegate.swift`. `requireFullScreen` no longer disables resizing; orientation locks may be ignored when resizable. | Audit fixed-width layouts, `Dimensions.get()` vs `useWindowDimensions()`, deep links (`applinks:ikeen.leslychuo.me`), and `expo-quick-actions` cold-start handling. |
| **Android Gradle Plugin 9 (`compileSdk 37`)** | AGP 9 ignores project-wide `android.defaults.buildfeatures.buildconfig`; each library must declare `buildConfig = true`. | Test clean Android release build (`./gradlew assembleRelease`); patch or upgrade any third-party native lib failing on `BuildConfig`. |
| **Android R8 Minification Enabled by Default** | `android.enableMinifyInReleaseBuilds=true` is now default. Release builds can hang or OOM under Gradle's default 2 GB heap, or strip reflection-used classes. | Bump Gradle JVM heap (`org.gradle.jvmargs=-Xmx4096m -XX:MaxMetaspaceSize=1024m`) via `expo-build-properties` and add ProGuard keep rules if needed (or opt out temporarily while stabilizing). |
| **`NODE_ENV` Explicit Override in Expo CLI** | Expo CLI sets `NODE_ENV=development` or `production` based on the command, overriding inherited shell values. | Verify `.env` loading in `apps/mobile/src/lib/env.ts` does not rely on custom `NODE_ENV` values. |
| **`expo-file-system` `File.write()` Async** | `File.write()` is now async (`File.writeSync()` preserves synchronous behavior). | Grep `apps/mobile/src/` for `.write(` on `expo-file-system` `File` instances before shipping. |
| **`expo-sqlite` libSQL Removal** | `syncLibSQL()` and `libSQLOptions` removed. | No impact (iKeen uses Drizzle + custom outbox sync). |

---

## 3. Step-by-Step Migration Runbook

### Phase 0: Pre-Flight Safety
1. Cut a dedicated branch from `dev`: `git checkout -b chore/mobile-expo-sdk-58`.
2. Ensure the baseline passes cleanly before changing versions:
   ```bash
   bun run check-types
   bun --filter=@repo/mobile run build
   ```
3. Bump `apps/mobile/app.json` (`expo.version`) and `apps/mobile/package.json` (`version`) per `docs/releases/RELEASE_PROCESS.md` **because `runtimeVersion.policy` is `"appVersion"`** — SDK 58 changes native binaries, so OTA updates from SDK 57 **must never** cross-deliver to SDK 58 clients.

### Phase 1: Upgrade Expo SDK & Dependencies
Run from `apps/mobile`:
```bash
# 1. Upgrade core Expo package to SDK 58 (preserve tilde range)
bunx expo install expo@~58.1.0

# 2. Align all Expo SDK packages, React 19.3, and React Native 0.88
bunx expo install --fix

# 3. Update devDependencies that track SDK major version
bun add -d eslint-config-expo@~58.0.0 babel-preset-expo@~58.0.0 @types/react@~19.3.0 --cwd apps/mobile

# 4. Re-link monorepo lockfile from repo root
cd ../.. && bun install
```

> **Monorepo React Alignment Warning:** Check root `package.json`, `apps/web/package.json`, and `apps/desktop/package.json` for React version drift. If Bun hoists React `19.3` to the root, verify `apps/web` (Next.js 16) and `apps/desktop` (Vite) still pass `bun run check-types` and `bun run build`. Pin/isolate if needed.

### Phase 2: Automated Diagnostics & Code Fixes
1. Run Expo Doctor:
   ```bash
   cd apps/mobile && bunx expo-doctor
   ```
2. Apply the code fixes identified in Section 2.3:
   - Update `apps/mobile/src/components/app-tabs.ios.tsx` (`expo-router/native-tabs`).
   - Replace `expo-router/build/react-navigation` in `apps/mobile/src/app/agent/index.tsx`.
   - Audit `apps/mobile/src/lib/services/notification.service.ts` foreground handler.
   - Audit `Gesture.Pan()` / `Gesture.Tap()` if RNGH moved to v3.
   - Fix any Strict TypeScript API ref errors surfaced by `bun run check-types`.
3. Add `expo-build-properties` (if not present) in `apps/mobile/app.json` to configure Gradle memory for R8 and verify iOS deployment target (`>= 15.1` for main app and Share Extension):
   ```json
   [
     "expo-build-properties",
     {
       "android": {
         "enableMinifyInReleaseBuilds": true,
         "extraProguardRules": "-keep class expo.modules.** { *; }"
       },
       "ios": {
         "deploymentTarget": "15.1"
       }
     }
   ]
   ```

### Phase 3: Regenerate Native Projects (CNG) & Device Verification
> **Golden Rule:** Never declare an Expo SDK upgrade complete based only on `tsc` or `expo export`. SDK 58's biggest failure modes (iOS 27 `SceneDelegate` launch crash, AGP 9 `BuildConfig`, R8 stripping) only surface in a **real native build launched on a device/simulator**.

```bash
# Clean regenerate android/ and ios/ from app.json
cd apps/mobile
bunx expo prebuild --clean

# Verify Android release build locally (catches AGP 9 + R8 issues early)
cd android && ./gradlew assembleRelease

# Build EAS development client for iOS (Xcode 27) & Android
eas build --profile development --platform all
```

### Phase 4: End-to-End QA Verification Matrix

| Test Area | Verification Steps | Pass Criteria |
| --- | --- | --- |
| **Cold Launch (iOS 27 & Android)** | Launch release/dev build from cold state | No `SceneDelegate` crash; splash screen hides cleanly |
| **Full-Screen Background Invariant** | Push/pop `NoteEditor`, `search`, `agent`, `reminders`, switch tabs | Zero Android GPU bleed-through; stationary tab background |
| **Deep Links & Universal Links** | Open `https://ikeen.leslychuo.me/s/<slug>` and `ikeen://` from cold & warm state | Routes to correct screen via `SceneDelegate` URL forwarding |
| **OS Share Receiver (`expo-sharing`)** | Share text, image, and URL from Safari/Chrome into iKeen | Share sheet opens without extension crash; imports cleanly |
| **Quick Actions (`expo-quick-actions`)** | Long-press app icon → New Note / Ask iKeen / Reminders | Opens target route from cold start |
| **Notifications & Foreground Handling** | Trigger reminder & push notification while app is foregrounded & backgrounded | Single clean notification; tap opens target note/reminder |
| **Audio / Video / Image Attachments** | Record audio (`expo-audio`), pick photo (`expo-image-picker`), preview video (`expo-video`) | Uploads via MediaDock outbox; pinch-to-zoom & pan gestures smooth |
| **SQLite Local-First & Sync** | Create/edit offline, reconnect, verify Drizzle live queries + sync push/pull | Zero data loss; `expo-sqlite` migrations apply cleanly |
| **AI Agent Chat Streaming** | Send message in `/agent`, verify `expo/fetch` SSE stream + tool cards | Smooth streaming; keyboard animation works |
| **Resizable Window (iOS 27 / iPad)** | Resize window / rotate / split-screen | Layouts adapt via `useWindowDimensions()`; no clipped headers |

---

## 4. Rollback & Release Strategy

1. **Binary Isolation:** Because `runtimeVersion.policy` is `"appVersion"`, bumping `2.8.0 → 2.9.0` (or `3.0.0`) ensures existing SDK 57 users stay safely on `2.8.0` OTA updates while SDK 58 binaries roll out on a clean channel.
2. **Staged Rollout:** Ship to EAS `preview` (internal TestFlight + internal Android APK) → soak test for 48 hours → Play Store 10% staged rollout & App Store phased release.
3. **Emergency Fallback:** If R8 breaks a native library in production release builds, temporarily set `enableMinifyInReleaseBuilds: false` in `expo-build-properties` while adding missing ProGuard keep rules.

---

## 5. Preparing for Expo SDK 59 (Early 2027 Horizon)

Expo SDK 59 entered beta on **December 16, 2026** (stable expected January 2027) with three major shifts to track after landing SDK 58:
- **Swift Package Manager (SwiftPM) by Default:** CocoaPods trunk became read-only on December 2, 2026. Once on SDK 58, audit `react-native-notify-kit`, `react-native-enriched-markdown`, and `expo-quick-actions` for SwiftPM support.
- **Expo Modules 2.0:** Only affects custom native modules (none currently in `apps/mobile`, keeping iKeen low-risk).
- **On-Device LLM Package:** Worth evaluating in 2027 for offline note summarization & quick-capture tagging alongside iKeen Agent Orchestra.

---

## 6. Authoritative References

- [Expo SDK 58 Changelog](https://expo.dev/changelog/sdk-58)
- [How to Upgrade to Expo SDK 58](https://expo.dev/blog/how-to-upgrade-to-sdk-58)
- [Expo SDK Upgrade Walkthrough](https://docs.expo.dev/workflow/upgrading-expo-sdk-walkthrough/)
- [Expo SDK 59 Beta Announcement](https://expo.dev/changelog/sdk-59-beta)
- [React Native New Architecture Guide](https://docs.expo.dev/guides/new-architecture/)
- Internal: [`docs/ANDROID_BUILD_GUIDE.md`](../ANDROID_BUILD_GUIDE.md), [`docs/IOS_BUILD_GUIDE.md`](../IOS_BUILD_GUIDE.md), [`docs/releases/RELEASE_PROCESS.md`](../releases/RELEASE_PROCESS.md)
