# Android Build Guide (APK & AAB)

This guide covers the environment setup, configuration architecture, signing requirements, and end-to-end workflows for building Android **APK** (direct sideload/testing) and **AAB** (Google Play Store) artifacts for `apps/mobile` (`@repo/mobile`, Expo SDK 57 / React Native 0.86).

For iOS builds, see [docs/IOS_BUILD_GUIDE.md](IOS_BUILD_GUIDE.md). For official release versioning, synchronized metadata bumps, and Git tagging rules, see [docs/releases/RELEASE_PROCESS.md](releases/RELEASE_PROCESS.md).

---

## 1. Choosing Output Format & Build Path

| Artifact | Primary Use | Recommended Path | Notes |
| --- | --- | --- | --- |
| **`.aab`** (Android App Bundle) | Google Play Store submission | **EAS Build** (`production` profile) | Play Store requires `.aab` signed with your registered upload keystore and an incremented `versionCode`. |
| **`.apk`** (Android Package) | Direct sideloading, QA on device, side-by-side test builds | **EAS Build** (`preview`) or **Local Gradle** (`:app:assembleRelease`) | Can be debug-signed for standalone test installs or release-signed to upgrade existing installs. |

```mermaid
flowchart TD
    Start["Pre-flight Checks<br/>(check-types, expo export)"] --> Choice{"Target?"}
    Choice -->|"Play Store / Official Release"| EAS["EAS Build<br/>eas build -p android --profile production"]
    Choice -->|"Local Testing / Custom APK or AAB"| Prebuild["Expo CNG Prebuild<br/>APP_ENV + EXPO_PUBLIC_API_URL"]
    Prebuild --> Gradle{"Gradle Task"}
    Gradle -->|APK| APK["./gradlew :app:assembleRelease"]
    Gradle -->|AAB| AAB["./gradlew :app:bundleRelease"]
    APK --> Verify["Verify with aapt2 & apksigner"]
    AAB --> Verify
    EAS --> Store["Play Console / Direct Download"]
```

---

## 2. How Mobile Configuration Works

`apps/mobile` uses **Expo Continuous Native Generation (CNG)**: the `apps/mobile/android/` folder is gitignored and generated on demand from `app.json`, `app.config.ts`, and Expo config plugins.

### Dynamic App Variants (`apps/mobile/app.config.ts`)
`app.config.ts` wraps `app.json` and overrides identity fields based on `APP_ENV`:

| `APP_ENV` | App Display Name | Android `package` (`applicationId`) | Firebase Config Env Var |
| --- | --- | --- | --- |
| `production` | `iKeen` | `com.techforgelee.ikeen` | `GOOGLE_SERVICES_FILE` |
| unset / anything else | `iKeen (DEV)` | `com.techforgelee.ikeen.dev` | `GOOGLE_SERVICES_FILE_DEV` |

> [!IMPORTANT]
> Because `app.config.ts` takes precedence over `app.json`, changing `expo.android.package` in `app.json` alone will be overridden unless `app.config.ts` is updated or `APP_ENV` is set appropriately.

### API Endpoint (`EXPO_PUBLIC_API_URL`)
`apps/mobile/src/lib/env.ts` validates `EXPO_PUBLIC_API_URL` at runtime and falls back to a local LAN IP if unset. Because `apps/api/src/main.ts` registers the global route prefix `api/v1`, **always include `/api/v1`**:

```bash
EXPO_PUBLIC_API_URL="https://api.ikeen.leslychuo.me/api/v1"
```

### Active Native Config Plugins
Every native build runs the plugins declared in `apps/mobile/app.json`, including:
- `expo-router`, `expo-sharing` (first-party Android share-sheet `SEND`/`SEND_MULTIPLE` intent filters + `ikeen://expo-sharing` routing)
- `expo-quick-actions` (generates adaptive `mipmap-*/shortcut_*` launcher shortcut drawables)
- `expo-notifications`, `expo-audio`, `expo-image-picker`, `expo-image`, `expo-video`, `expo-splash-screen`

Any change to `app.json`, `app.config.ts`, or native dependencies requires a fresh native build (Metro/JS-only reload will not apply config plugin changes).

---

## 3. Environment & Toolchain Setup

### Required Versions (Expo SDK 57)
- **Node.js**: `22.x` (`eas.json` pins `22.23.1`)
- **Bun**: `1.3.6` (monorepo package manager)
- **JDK**: **OpenJDK 21** (required by Gradle `9.3.1`)
- **Android SDK** (`ANDROID_HOME` and `ANDROID_SDK_ROOT` pointing to your SDK root):
  - `compileSdk` / `targetSdk`: `36` (`platforms;android-36`)
  - `minSdk`: `24`
  - `build-tools`: `36.0.0` (and `35.0.0` for `aapt2` / `apksigner`)
  - `NDK`: `27.1.12297006` (Gradle auto-downloads if SDK licenses are accepted)
- **EAS CLI** (for Workflow A): `eas-cli >= 24.7.0`

### Verify Local Toolchain
```bash
# 1. Check Java & Android SDK
java -version
echo "ANDROID_HOME=$ANDROID_HOME"

# 2. Accept Android SDK licenses (allows Gradle to auto-install NDK/build-tools)
yes | "$ANDROID_HOME/cmdline-tools/latest/bin/sdkmanager" --licenses

# 3. Install workspace dependencies from monorepo root
bun install
```

### Pre-Flight Verification (Recommended Before Every Build)
From the monorepo root:
```bash
bun run check-types
bun --filter=@repo/mobile run build   # Runs `expo export` to verify JS/asset bundling
```

---

## 4. Workflow A: EAS Build (Recommended for Google Play)

`apps/mobile/eas.json` is pre-configured with `appVersionSource: "remote"` and `autoIncrement: true` for production builds, so EAS automatically manages Play Store signing credentials and monotonic `versionCode` increments.

### Build Profiles (`apps/mobile/eas.json`)
- **`development`**: Development client (`developmentClient: true`, internal distribution).
- **`preview`**: Internal testing build (`distribution: "internal"`).
- **`production`**: Store release build (`autoIncrement: true`, outputs signed `.aab`).

### Authentication & Environment Variables
```bash
# Interactive login (local machine)
bun x eas-cli login

# Or non-interactive (CI / headless environments)
export EXPO_TOKEN="<your-expo-personal-access-token>"
```

Ensure `EXPO_PUBLIC_API_URL`, `APP_ENV=production`, and (if using FCM) `GOOGLE_SERVICES_FILE` are configured in your EAS project environment variables (`eas env:list`).

### Triggering Builds
Run from `apps/mobile`:
```bash
# Production Play Store .aab (EAS Cloud)
bun x eas-cli build --platform android --profile production

# Production Play Store .aab built locally using EAS managed credentials
bun x eas-cli build --platform android --profile production --local

# Internal preview build
bun x eas-cli build --platform android --profile preview

# Submit latest production .aab to Google Play Console
bun x eas-cli submit --platform android --profile production
```

> [!TIP]
> To make the `preview` profile output a directly installable `.apk` on EAS instead of an `.aab`, add `"android": { "buildType": "apk" }` under `build.preview` in `apps/mobile/eas.json`.

---

## 5. Workflow B: Local Gradle Build (APK or AAB)

Use this workflow when you want to compile directly on your machine or VM without waiting for EAS queues.

### Step 1: Generate the Native Android Project (Prebuild)
Run from `apps/mobile`:
```bash
APP_ENV=production \
EXPO_PUBLIC_API_URL="https://api.ikeen.leslychuo.me/api/v1" \
bun x expo prebuild --platform android --clean --no-install
```

> [!NOTE]
> `expo prebuild` may update the `android` / `ios` scripts in `apps/mobile/package.json` from `expo start --android` to `expo run:android`. Check `git diff apps/mobile/package.json` and restore if you don't intend to commit that change.

### Step 2: Configure Release Signing (Required for Play Store `.aab`)
By default, Expo's generated `android/app/build.gradle` signs `release` builds with `signingConfigs.debug`.
- **For standalone test APKs**: Default debug signing works immediately for sideloading onto Android devices.
- **For Google Play `.aab` or upgrading an existing Play-signed app**: Configure your Play upload keystore outside of Git (for example in `~/.gradle/gradle.properties` or via environment variables):

```properties
# ~/.gradle/gradle.properties (NEVER commit to Git)
MYAPP_UPLOAD_STORE_FILE=/secure/path/to/ikeen-upload.keystore
MYAPP_UPLOAD_KEY_ALIAS=ikeen-upload
MYAPP_UPLOAD_STORE_PASSWORD=***
MYAPP_UPLOAD_KEY_PASSWORD=***
```

Then wire `signingConfigs.release` in `apps/mobile/android/app/build.gradle`:
```groovy
signingConfigs {
    release {
        if (project.hasProperty('MYAPP_UPLOAD_STORE_FILE')) {
            storeFile file(MYAPP_UPLOAD_STORE_FILE)
            storePassword MYAPP_UPLOAD_STORE_PASSWORD
            keyAlias MYAPP_UPLOAD_KEY_ALIAS
            keyPassword MYAPP_UPLOAD_KEY_PASSWORD
        }
    }
}
buildTypes {
    release {
        signingConfig signingConfigs.release
        // ...
    }
}
```

Also set `versionCode` in `apps/mobile/android/app/build.gradle` (or `expo.android.versionCode` in `app.json` before prebuild) to an integer strictly higher than your latest Play Console upload.

### Step 3A: Build an APK (`:app:assembleRelease`)
Run from `apps/mobile/android`:

```bash
# Fast single-ABI APK for modern 64-bit Android phones (~59 MB, ~4x faster compile)
APP_ENV=production \
EXPO_PUBLIC_API_URL="https://api.ikeen.leslychuo.me/api/v1" \
ANDROID_HOME=/opt/android-sdk \
ANDROID_SDK_ROOT=/opt/android-sdk \
./gradlew :app:assembleRelease \
  --no-daemon \
  --max-workers=2 \
  -PreactNativeArchitectures=arm64-v8a
```

To build a universal fat APK supporting all ABIs (`armeabi-v7a`, `arm64-v8a`, `x86`, `x86_64`), omit `-PreactNativeArchitectures=arm64-v8a`:
```bash
APP_ENV=production \
EXPO_PUBLIC_API_URL="https://api.ikeen.leslychuo.me/api/v1" \
./gradlew :app:assembleRelease --no-daemon --max-workers=2
```

**Output:**
```text
apps/mobile/android/app/build/outputs/apk/release/app-release.apk
```

### Step 3B: Build an AAB (`:app:bundleRelease`)
Run from `apps/mobile/android`:
```bash
APP_ENV=production \
EXPO_PUBLIC_API_URL="https://api.ikeen.leslychuo.me/api/v1" \
./gradlew :app:bundleRelease --no-daemon --max-workers=2
```

**Output:**
```text
apps/mobile/android/app/build/outputs/bundle/release/app-release.aab
```

> [!TIP]
> Always prefix Gradle commands with `:app:` (`:app:assembleRelease` or `:app:bundleRelease`). Running unscoped `assembleRelease` builds and lints standalone AARs for 30+ `node_modules` subprojects, dramatically increasing build time.

### Testing an `.aab` Locally with `bundletool`
Android devices cannot install `.aab` files directly; use Google's `bundletool` to generate device-specific APKs from your `.aab`:
```bash
bundletool build-apks \
  --bundle=apps/mobile/android/app/build/outputs/bundle/release/app-release.aab \
  --output=/tmp/ikeen.apks \
  --mode=universal

# Install directly to a connected device over ADB
bundletool install-apks --apks=/tmp/ikeen.apks
```

---

## 6. Side-by-Side Test Builds (Custom Package ID)

To install a test APK alongside your existing `com.techforgelee.ikeen` installation without overwriting data:

1. Remember Android package naming rules: dot-separated segments may only contain letters, digits, and underscores (`_`)—**hyphens (`-`) are illegal** in Gradle `namespace`/`applicationId`. Use e.g. `com.techforgelee.ikeen_cloud`.
2. Temporarily override `APP_BUNDLE_IDENTIFIER` and `APP_NAME` in `apps/mobile/app.config.ts` only during `expo prebuild`, then restore `app.config.ts` immediately afterward:

```bash
# Run from apps/mobile
cp app.config.ts /tmp/app.config.ts.bak
trap 'mv /tmp/app.config.ts.bak app.config.ts' EXIT

node -e '
const fs = require("fs");
let cfg = fs.readFileSync("app.config.ts", "utf8");
cfg = cfg.replace(/const APP_BUNDLE_IDENTIFIER = ".*?";/, "const APP_BUNDLE_IDENTIFIER = \"com.techforgelee.ikeen_cloud\";");
cfg = cfg.replace(/const APP_NAME = ".*?";/, "const APP_NAME = \"iKeen Cloud\";");
fs.writeFileSync("app.config.ts", cfg);
'

APP_ENV=production \
EXPO_PUBLIC_API_URL="https://api.ikeen.leslychuo.me/api/v1" \
bun x expo prebuild --platform android --clean --no-install
```

3. Run `./gradlew :app:assembleRelease` as in Step 3A. Your Git working tree remains completely clean because `app.config.ts` is restored and `apps/mobile/android/` is gitignored.

---

## 7. Verifying the Built Artifact

Before distributing or uploading, inspect the generated APK:

```bash
APK="apps/mobile/android/app/build/outputs/apk/release/app-release.apk"

# 1. Verify package name, versionCode, versionName, SDK versions, and permissions
"$ANDROID_HOME/build-tools/35.0.0/aapt2" dump badging "$APK" | head -n 15

# 2. Verify APK signature certificate
"$ANDROID_HOME/build-tools/35.0.0/apksigner" verify --print-certs "$APK"

# 3. Verify embedded API URL inside the compiled Hermes bundle
grep -aoE "https://api\.ikeen\.leslychuo\.me/api/v1" \
  apps/mobile/android/app/build/generated/assets/react/release/index.android.bundle | head -n 3

# 4. Verify native quick-action adaptive shortcut icons were packaged
"$ANDROID_HOME/build-tools/35.0.0/aapt2" dump resources "$APK" | grep "mipmap/shortcut_"

# 5. Install on a connected USB/ADB device
adb install -r "$APK"
```

---

## 8. Troubleshooting

| Symptom | Cause | Fix |
| --- | --- | --- |
| `HTTP 429 Too Many Requests` from `repo.maven.apache.org` | Shared cloud/CI IP rate-limited by Maven Central (also triggered when `plugins.gradle.org/m2` redirects standard JARs to Maven Central). | Pass a Gradle `--init-script` that prepends Google's official Maven Central mirror (`https://maven-central.storage-download.googleapis.com/maven2`) ahead of `google()` and `gradlePluginPortal()` in `beforeSettings`, `settingsEvaluated`, and `allprojects`. |
| Gradle killed / OOM / very slow C++ build | Default `gradle.properties` compiles all 4 ABIs in parallel (`armeabi-v7a,arm64-v8a,x86,x86_64`). | Pass `--max-workers=2` and `-PreactNativeArchitectures=arm64-v8a` for single-ABI testing, or ensure at least 8 GB RAM + swap for universal builds. |
| APK has `com.techforgelee.ikeen.dev` instead of production package | `APP_ENV=production` was not passed to `expo prebuild`, or `app.json` was edited instead of `app.config.ts`. | Always pass `APP_ENV=production` to both `expo prebuild` and `./gradlew`. |
| All API calls return `404` in built APK | `EXPO_PUBLIC_API_URL` omitted the `/api/v1` global prefix. | Set `EXPO_PUBLIC_API_URL="https://api.ikeen.leslychuo.me/api/v1"` during the Gradle build step (Metro inlines `EXPO_PUBLIC_*` at bundle time). |
| New config plugin changes (e.g., Quick Actions icons, Share Intent filters) don't appear | Config plugins only apply during `expo prebuild` and native compilation. | Re-run `expo prebuild --platform android --clean` and rebuild the APK/AAB. |
| "App not installed" when sideloading over an existing install | Signature mismatch between Play Store / previous keystore and local debug keystore. | Uninstall the existing app first, use a different `applicationId` (Section 6), or sign with the same keystore. |

### Reference: Maven Central Mirror Init Script (for Rate-Limited CI/Cloud VMs)
If `repo.maven.apache.org` returns HTTP 429, save this outside the repo (e.g. `/tmp/maven-mirror.gradle`) and pass `--init-script /tmp/maven-mirror.gradle` to `./gradlew`:

```groovy
def mirrorUrl = "https://maven-central.storage-download.googleapis.com/maven2"

def patchRepos = { RepositoryHandler repos, boolean includePluginPortal = false ->
    repos.all { ArtifactRepository repo ->
        if (repo instanceof MavenArtifactRepository) {
            def url = repo.url.toString()
            if (url.startsWith("https://repo.maven.apache.org/maven2") ||
                url.startsWith("http://repo.maven.apache.org/maven2") ||
                url.startsWith("https://repo1.maven.org/maven2") ||
                url.startsWith("http://repo1.maven.org/maven2")) {
                repo.setUrl(mirrorUrl)
            }
        }
    }
    def existing = repos.find { it instanceof MavenArtifactRepository && it.url.toString().startsWith(mirrorUrl) }
    if (existing == null) {
        def mirrorRepo = repos.maven {
            name = "GoogleMavenCentralMirror"
            url = uri(mirrorUrl)
        }
        repos.remove(mirrorRepo)
        repos.addFirst(mirrorRepo)
    } else if (repos.indexOf(existing) > 0) {
        repos.remove(existing)
        repos.addFirst(existing)
    }
    if (includePluginPortal) {
        if (!repos.any { it instanceof MavenArtifactRepository && it.url.toString().contains("dl.google.com") }) {
            repos.google()
        }
        if (!repos.any { it instanceof MavenArtifactRepository && it.url.toString().contains("plugins.gradle.org") }) {
            repos.gradlePluginPortal()
        }
    }
}

gradle.beforeSettings { settings ->
    patchRepos(settings.pluginManagement.repositories, true)
    patchRepos(settings.dependencyResolutionManagement.repositories, false)
    patchRepos(settings.buildscript.repositories, true)
}

gradle.settingsEvaluated { settings ->
    patchRepos(settings.pluginManagement.repositories, true)
    patchRepos(settings.dependencyResolutionManagement.repositories, false)
    patchRepos(settings.buildscript.repositories, true)
}

gradle.allprojects { project ->
    patchRepos(project.buildscript.repositories, true)
    patchRepos(project.repositories, false)
    project.afterEvaluate {
        patchRepos(project.buildscript.repositories, true)
        patchRepos(project.repositories, false)
    }
}
```
