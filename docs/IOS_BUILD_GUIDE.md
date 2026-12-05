# iOS Build Guide (IPA & Simulator)

This guide covers the environment setup, Apple Developer & multi-target signing configuration, and end-to-end workflows for building iOS **`.ipa`** (App Store / TestFlight / Ad Hoc device install) and **`.app`** (iOS Simulator) artifacts for `apps/mobile` (`@repo/mobile`, Expo SDK 57 / React Native 0.86).

For Android builds, see [docs/ANDROID_BUILD_GUIDE.md](ANDROID_BUILD_GUIDE.md). For official release versioning, synchronized metadata bumps, and Git tagging rules, see [docs/releases/RELEASE_PROCESS.md](releases/RELEASE_PROCESS.md).

---

## 1. Choosing Output Format & Build Path

| Artifact | Primary Use | Recommended Path | Apple Developer Account? |
| --- | --- | --- | --- |
| **`.ipa` (App Store / TestFlight)** | TestFlight QA & App Store release | **EAS Build** (`production` profile) | **Yes** (paid Apple Developer Program) |
| **`.ipa` (Ad Hoc / Internal)** | Direct install on registered physical iPhones | **EAS Build** (`preview` or `development`) | **Yes** (devices registered via `eas device:create`) |
| **`.app` (iOS Simulator)** | Local macOS Simulator testing | **Local Xcode / `expo run:ios`** (or EAS with `"simulator": true`) | **No** (free, runs on macOS Simulator only) |

> [!IMPORTANT]
> Local iOS builds (`expo prebuild --platform ios`, `pod install`, `xcodebuild`) require **macOS with Xcode**. On Linux or Windows, use **EAS Cloud Build** (`eas build --platform ios`).

```mermaid
flowchart TD
    Start["Pre-flight Checks<br/>(check-types, expo export)"] --> Choice{"Target?"}
    Choice -->|"App Store / TestFlight / Linux & Windows"| EAS["EAS Cloud Build<br/>eas build -p ios --profile production"]
    Choice -->|"Local macOS Simulator or Archive"| Prebuild["Expo CNG Prebuild<br/>APP_ENV + EXPO_PUBLIC_API_URL"]
    Prebuild --> Pods["cd ios && pod install"]
    Pods --> Target{"Local Output?"}
    Target -->|Simulator| Sim["expo run:ios --configuration Release"]
    Target -->|"Device / .ipa"| Archive["xcodebuild archive → -exportArchive"]
    EAS --> Submit["eas submit -p ios → TestFlight / App Store"]
```

---

## 2. How Mobile iOS Configuration Works

`apps/mobile` uses **Expo Continuous Native Generation (CNG)**: the `apps/mobile/ios/` folder is gitignored and generated fresh on demand from `app.json`, `app.config.ts`, and Expo config plugins.

### Dynamic App Variants (`apps/mobile/app.config.ts`)
`app.config.ts` wraps `app.json` and resolves iOS identity dynamically via `APP_ENV`:

| `APP_ENV` | App Display Name | iOS `bundleIdentifier` | Share Extension Bundle ID |
| --- | --- | --- | --- |
| `production` | `iKeen` | `com.techforgelee.ikeen` | `com.techforgelee.ikeen.expo-sharing-extension` |
| unset / anything else | `iKeen (DEV)` | `com.techforgelee.ikeen.dev` | `com.techforgelee.ikeen.dev.expo-sharing-extension` |

> [!IMPORTANT]
> Because `app.config.ts` overrides `ios.bundleIdentifier` and `name`, editing `app.json` alone will be superseded unless `app.config.ts` is updated or `APP_ENV` is set accordingly.

### API Endpoint (`EXPO_PUBLIC_API_URL`)
`apps/mobile/src/lib/env.ts` reads `EXPO_PUBLIC_API_URL` at bundle time and falls back to a local LAN IP if unset. Because `apps/api/src/main.ts` uses the global `api/v1` prefix, **always include `/api/v1`**:

```bash
EXPO_PUBLIC_API_URL="https://api.ikeen.leslychuo.me/api/v1"
```

### iOS Entitlements, Capabilities & Multi-Target Plugins (`apps/mobile/app.json`)
`apps/mobile` configures several iOS-native capabilities that must match your Apple Developer App IDs and provisioning profiles:

1. **Share Extension (`expo-sharing`)**:
   - Generates a **second native Xcode target** (the iOS Share Extension) sharing data via **App Group** `group.com.techforgelee.ikeen`.
   - Both the main app App ID **and** the Share Extension App ID must have the **App Groups** capability enabled and linked to `group.com.techforgelee.ikeen`.
   - Activation rules support Web URLs (1), Web Pages (1), Text, Images (up to 10), Videos (up to 3), and Files (up to 10).
2. **Universal Links (`ios.associatedDomains`)**:
   - Registers `applinks:ikeen.leslychuo.me` for opening `/s/:slug` shared note links directly in iKeen.
   - Requires the **Associated Domains** capability on the main App ID and an `apple-app-site-association` (AASA) file served at `https://ikeen.leslychuo.me/.well-known/apple-app-site-association`.
3. **Push Notifications (`expo-notifications`)**:
   - Enables `enableBackgroundRemoteNotifications: true` (`UIBackgroundModes: ["remote-notification"]`) and bundles `./assets/sounds/notification.wav`.
   - Requires the **Push Notifications** capability + an APNs key registered with Expo/EAS.
4. **Home-Screen Quick Actions (`expo-quick-actions`)**:
   - Injects 4 static `UIApplicationShortcutItems` directly into `Info.plist` using native SF Symbols (`square.and.pencil`, `note.text`, `sparkles`, `bell`), available immediately on long-press even before first app launch.
5. **App Icon (`ios.icon`)**:
   - Uses the Apple Icon Composer bundle at `./assets/expo.icon` (`Assets/` + `icon.json`).
6. **Privacy Usage Descriptions (`ios.infoPlist`)**:
   - `NSCameraUsageDescription`, `NSPhotoLibraryUsageDescription`, and `NSMicrophoneUsageDescription` are declared in `app.json`.

Any change to `app.json`, `app.config.ts`, or native dependencies requires a fresh native build (JS/Metro reload will not update `Info.plist`, entitlements, or Share Extension targets).

---

## 3. Environment & Toolchain Setup

### Required Versions (Expo SDK 57)
- **For EAS Cloud Builds (macOS, Linux, or Windows)**:
  - Node.js `22.x` (`22.23.1`), Bun `1.3.6`
  - `eas-cli >= 24.7.0`
  - Active **Apple Developer Program** membership (for physical device / TestFlight / App Store builds)
- **Additional Requirements for Local iOS Builds (macOS only)**:
  - **macOS** (Apple Silicon recommended)
  - **Xcode** (latest stable Xcode matching Expo SDK 57 / iOS SDK, including Command Line Tools and iOS Simulator runtime)
  - **CocoaPods** (`brew install cocoapods` or Ruby gem)

### Verify Local Toolchain (macOS)
```bash
# 1. Check Xcode & Command Line Tools
xcodebuild -version
xcode-select -p

# 2. Check CocoaPods
pod --version

# 3. Install workspace dependencies from monorepo root
bun install
```

### Pre-Flight Verification (Recommended Before Every Build)
From the monorepo root:
```bash
bun run check-types
bun --filter=@repo/mobile run build   # Runs `expo export` to verify JS/asset resolution
```

---

## 4. Workflow A: EAS Build (Recommended for TestFlight, App Store & Ad Hoc)

EAS Build is the recommended workflow for iOS because it **automatically creates and syncs multi-target signing credentials** (Distribution Certificate, App IDs, App Group `group.com.techforgelee.ikeen`, and separate Provisioning Profiles for both the main app and the `expo-sharing` Share Extension) as well as monotonic remote `buildNumber` auto-increment (`appVersionSource: "remote"`).

### Build Profiles (`apps/mobile/eas.json`)
- **`development`**: Development client (`developmentClient: true`, `distribution: "internal"`).
- **`preview`**: Internal Ad Hoc `.ipa` (`distribution: "internal"`) installable on registered iPhones.
- **`production`**: App Store / TestFlight `.ipa` (`autoIncrement: true`).

### Authentication & Device Registration
```bash
# 1. Log in to Expo (local machine)
bun x eas-cli login

# Or non-interactive (CI / headless environments)
export EXPO_TOKEN="<your-expo-personal-access-token>"

# 2. Register physical iPhones for `development` / `preview` Ad Hoc installs
# (Generates a QR code / profile URL to register each device's UDID with Apple)
cd apps/mobile
bun x eas-cli device:create
```

Verify that `EXPO_PUBLIC_API_URL`, `APP_ENV=production`, and Apple credentials are configured in your EAS project (`eas env:list` and `eas credentials --platform ios`).

### Triggering Builds & Submitting to App Store Connect
Run from `apps/mobile`:
```bash
# Production App Store / TestFlight .ipa (EAS Cloud)
bun x eas-cli build --platform ios --profile production

# Internal Ad Hoc .ipa for registered test devices
bun x eas-cli build --platform ios --profile preview

# Development client build for physical devices
bun x eas-cli build --platform ios --profile development

# Local macOS build using EAS managed credentials (requires macOS + Xcode)
bun x eas-cli build --platform ios --profile production --local

# Submit latest production .ipa to TestFlight / App Store Connect
bun x eas-cli submit --platform ios --profile production
```

> [!TIP]
> To generate a free **iOS Simulator** build (`.tar.gz` containing `.app`, no Apple Developer account required) via EAS, add `"ios": { "simulator": true }` to a dedicated simulator profile in `apps/mobile/eas.json` (or build locally on macOS in Workflow B below).

---

## 5. Workflow B: Local macOS + Xcode Build (Simulator or `.ipa`)

Use this workflow on macOS for rapid Simulator testing or manual Xcode archiving.

### Step 1: Generate the Native iOS Project (Prebuild)
Run from `apps/mobile`:
```bash
APP_ENV=production \
EXPO_PUBLIC_API_URL="https://api.ikeen.leslychuo.me/api/v1" \
bun x expo prebuild --platform ios --clean --no-install
```

> [!NOTE]
> `expo prebuild` may modify the `android` / `ios` scripts in `apps/mobile/package.json`. Review `git diff apps/mobile/package.json` and revert if you don't intend to commit those script changes.

### Step 2: Install CocoaPods Dependencies
```bash
cd apps/mobile/ios
pod install
```

### Step 3A: Build & Run on iOS Simulator (No Signing Needed)
From `apps/mobile`:
```bash
# Release build on Simulator (bundles production Hermes JS with EXPO_PUBLIC_API_URL)
APP_ENV=production \
EXPO_PUBLIC_API_URL="https://api.ikeen.leslychuo.me/api/v1" \
bun x expo run:ios --configuration Release
```

Or build the `.app` directly via `xcodebuild` (from `apps/mobile/ios`):
```bash
APP_ENV=production \
EXPO_PUBLIC_API_URL="https://api.ikeen.leslychuo.me/api/v1" \
xcodebuild \
  -workspace iKeen.xcworkspace \
  -scheme iKeen \
  -configuration Release \
  -sdk iphonesimulator \
  -derivedDataPath build
```

**Output:**
```text
apps/mobile/ios/build/Build/Products/Release-iphonesimulator/iKeen.app
```

### Step 3B: Build a Signed `.ipa` (Device / TestFlight / App Store)

#### Multi-Target Signing Setup (Required in Xcode)
1. Open `apps/mobile/ios/iKeen.xcworkspace` in Xcode (always open `.xcworkspace`, **never** `.xcodeproj`).
2. Select **both** the main app target (`iKeen`) **and** the Share Extension target (`ShareExtension` / `iKeenShareExtension`) under **Signing & Capabilities**:
   - Select the same Apple Developer **Team** on both targets.
   - Verify **App Groups** includes `group.com.techforgelee.ikeen` on both targets.
   - Verify **Associated Domains** (`applinks:ikeen.leslychuo.me`) and **Push Notifications** are enabled on the main target.
3. For App Store / TestFlight builds, ensure `CFBundleVersion` (build number) is strictly higher than your previous App Store Connect upload.

#### Archive & Export via CLI (`xcodebuild`)
From `apps/mobile/ios`:
```bash
# 1. Create the .xcarchive
APP_ENV=production \
EXPO_PUBLIC_API_URL="https://api.ikeen.leslychuo.me/api/v1" \
xcodebuild archive \
  -workspace iKeen.xcworkspace \
  -scheme iKeen \
  -configuration Release \
  -destination "generic/platform=iOS" \
  -archivePath build/iKeen.xcarchive

# 2. Export the signed .ipa using an ExportOptions.plist
# (`method`: "app-store-connect" for TestFlight/App Store, or "ad-hoc" for direct device install)
xcodebuild -exportArchive \
  -archivePath build/iKeen.xcarchive \
  -exportOptionsPlist /path/to/ExportOptions.plist \
  -exportPath build/export
```

Example minimal `ExportOptions.plist` (keep outside Git):
```xml
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>method</key>
  <string>app-store-connect</string>
  <key>signingStyle</key>
  <string>automatic</string>
  <key>teamID</key>
  <string>YOUR_APPLE_TEAM_ID</string>
</dict>
</plist>
```

**Output:**
```text
apps/mobile/ios/build/export/iKeen.ipa
```

*(Alternatively, in Xcode GUI select **Any iOS Device (arm64)** → **Product → Archive** → **Distribute App**.)*

---

## 6. Side-by-Side Test Builds (Custom Bundle Identifier)

`apps/mobile/app.config.ts` already supports installing the development variant (`com.techforgelee.ikeen.dev`, display name `iKeen (DEV)`) side-by-side alongside production (`com.techforgelee.ikeen`) simply by omitting `APP_ENV=production`.

If you need a custom bundle identifier (e.g., `com.techforgelee.ikeen.cloud`) for a one-off build:
- Note that iOS bundle identifiers allow letters, digits, dots, and hyphens (`-`), though dots (like `com.techforgelee.ikeen.cloud`) match `app.config.ts`'s convention (`com.techforgelee.ikeen.dev`).
- Temporarily override `APP_BUNDLE_IDENTIFIER` and `APP_NAME` in `apps/mobile/app.config.ts` before `expo prebuild --platform ios` (and restore immediately after).
- For physical device builds, remember Apple requires registering the new App ID + Share Extension App ID with App Group `group.com.techforgelee.ikeen` (or running `eas build` so EAS provisions them automatically).

---

## 7. Verifying the Built `.ipa` Artifact

On macOS, inspect the packaged `.ipa` before uploading to TestFlight or distributing:

```bash
IPA="apps/mobile/ios/build/export/iKeen.ipa"

# 1. Inspect Info.plist (bundle ID, version, build number, URL schemes, and Quick Actions)
unzip -p "$IPA" "Payload/*.app/Info.plist" | plutil -p - | \
  grep -A 25 -E "CFBundleIdentifier|CFBundleShortVersionString|CFBundleVersion|UIApplicationShortcutItems"

# 2. Verify the Share Extension .appex is bundled inside PlugIns/
unzip -l "$IPA" | grep -E "PlugIns/.*\.appex/"

# 3. Verify embedded API URL in the compiled JS bundle
unzip -p "$IPA" "Payload/*.app/main.jsbundle" | \
  grep -aoE "https://api\.ikeen\.leslychuo\.me/api/v1" | head -n 3

# 4. Verify code signature & entitlements (after unzipping to /tmp/ipa-check)
unzip -q "$IPA" -d /tmp/ipa-check
codesign -dv --verbose=4 /tmp/ipa-check/Payload/*.app
codesign -d --entitlements :- /tmp/ipa-check/Payload/*.app
rm -rf /tmp/ipa-check
```

You can also validate `app.json` + `app.config.ts` plugin evaluation on **any OS** (including Linux/CI) without Xcode:
```bash
cd apps/mobile
APP_ENV=production bun x expo config --type introspect --json
```

---

## 8. Troubleshooting

| Symptom | Cause | Fix |
| --- | --- | --- |
| Share Extension signing fails / `Provisioning profile doesn't include App Group` | `expo-sharing` adds a second Xcode target requiring its own App ID + Provisioning Profile with `group.com.techforgelee.ikeen`. | Use `eas credentials --platform ios` (EAS auto-provisions both targets) or enable **App Groups** (`group.com.techforgelee.ikeen`) on **both** the main App ID and Share Extension App ID in Apple Developer Portal. |
| Ad Hoc `.ipa` won't install on an iPhone | The device's UDID is not included in the Ad Hoc provisioning profile. | Run `eas device:create` to register the iPhone, then trigger a new `preview`/`development` build so the profile is regenerated. |
| `pod install` fails with stale specs or missing pod versions | Local CocoaPods specs repo is out of date or stale `Podfile.lock` cache. | Run `pod repo update && pod install --repo-update` inside `apps/mobile/ios/`. |
| All API requests return `404` | `EXPO_PUBLIC_API_URL` was unset or missing the `/api/v1` global prefix. | Set `EXPO_PUBLIC_API_URL="https://api.ikeen.leslychuo.me/api/v1"` in EAS env vars or before running `xcodebuild` / `expo run:ios`. |
| Home-screen Quick Actions or Universal Links don't work after code change | `UIApplicationShortcutItems` and `com.apple.developer.associated-domains` are baked into native `Info.plist`/entitlements at build time. | Re-run `expo prebuild --platform ios --clean` + `pod install` and create a fresh native build. |
| Universal Links open Safari instead of iKeen | Missing or invalid AASA file or unpropagated Apple CDN cache. | Verify `https://ikeen.leslychuo.me/.well-known/apple-app-site-association` lists `<TEAM_ID>.com.techforgelee.ikeen` for `/s/*` paths and matches `ios.associatedDomains`. |
| `xcodebuild` fails opening project | Built `.xcodeproj` instead of CocoaPods `.xcworkspace`. | Always build with `-workspace iKeen.xcworkspace`. |
