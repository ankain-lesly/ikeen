# Custom Font Integration Guide (`apps/mobile`)

This guide covers end-to-end custom font integration for **iKeen Mobile** (Expo SDK 57 / React Native 0.86 / Tailwind CSS v4 via Uniwind).

---

## 1. Prerequisites & Current Setup

- `expo-font` (`~57.0.3`) is already installed in `apps/mobile/package.json`.
- Tailwind CSS v4 font tokens live in `apps/mobile/src/global.css` (`--font-display`, `--font-mono`, `--font-rounded`, `--font-serif`).
- React Navigation header/tab fonts are configured in `apps/mobile/src/app/_layout.tsx` (`MyTheme.fonts`).

> **Important (Native Build Required):** Embedding fonts via the `expo-font` config plugin modifies native iOS `Info.plist` and Android `assets/fonts` resources. It requires a **new native build** (local Gradle APK or EAS Build) — it cannot be shipped via an EAS OTA JS update alone.

---

## 2. Step-by-Step Setup

### Step 1: Add Font Files
Place static `.ttf` or `.otf` weight files under `apps/mobile/assets/fonts/` using clear, consistent filenames:

```text
apps/mobile/assets/fonts/
├── PlusJakartaSans-Regular.ttf
├── PlusJakartaSans-Medium.ttf
├── PlusJakartaSans-SemiBold.ttf
└── PlusJakartaSans-Bold.ttf
```

> **Android Gotcha:** Avoid relying on variable fonts or synthetic `fontWeight: "600"` on Android custom fonts. Android often falls back to Roboto if a matching explicit weight file isn't mapped. Always ship discrete Regular / Medium / SemiBold / Bold `.ttf` files.

### Step 2: Register in `apps/mobile/app.json` (Static Native Embedding — Recommended)
Add the `expo-font` config plugin to `expo.plugins` in `apps/mobile/app.json`:

```json
{
  "expo": {
    "plugins": [
      [
        "expo-font",
        {
          "fonts": [
            "./assets/fonts/PlusJakartaSans-Regular.ttf",
            "./assets/fonts/PlusJakartaSans-Medium.ttf",
            "./assets/fonts/PlusJakartaSans-SemiBold.ttf",
            "./assets/fonts/PlusJakartaSans-Bold.ttf"
          ]
        }
      ]
    ]
  }
}
```

**Why static embedding over `useFonts`:**
- Fonts are available synchronously on frame 1 (zero splash-screen delay and zero FOUT/layout flash).
- No async loading state needed in `_layout.tsx`.

*(Runtime alternative: if you ever need dynamically loaded fonts without prebuild, use `const [loaded] = useFonts({ ... })` alongside `SplashScreen.preventAutoHideAsync()` in `apps/mobile/src/app/_layout.tsx`.)*

### Step 3: Verify Platform Font Family Names
- **Android** resolves fonts by **filename without extension** (e.g., `"PlusJakartaSans-SemiBold"`).
- **iOS** resolves fonts by **PostScript name** embedded inside the `.ttf`/`.otf` metadata.
- Keep the filename identical to the font's PostScript name (verify with `fc-scan <file>.ttf | grep postscriptname` on Linux or Font Book on macOS) so the exact same string works on both iOS and Android.

### Step 4: Wire Tailwind CSS v4 / Uniwind Tokens (`apps/mobile/src/global.css`)
Map your font families inside `@theme` in `apps/mobile/src/global.css`:

```css
@theme {
  --font-sans: 'PlusJakartaSans-Regular', system-ui, sans-serif;
  --font-sans-medium: 'PlusJakartaSans-Medium', system-ui, sans-serif;
  --font-sans-semibold: 'PlusJakartaSans-SemiBold', system-ui, sans-serif;
  --font-sans-bold: 'PlusJakartaSans-Bold', system-ui, sans-serif;
  --font-display: 'PlusJakartaSans-Bold', system-ui, sans-serif;
}
```

### Step 5: Wire React Navigation Native Headers (`apps/mobile/src/app/_layout.tsx`)
Update `MyTheme.fonts` in `apps/mobile/src/app/_layout.tsx` so native `<Stack>` header titles and back labels use the custom font:

```ts
fonts: {
  ...Theme.fonts,
  regular: { fontFamily: "PlusJakartaSans-Regular", fontWeight: "400" },
  medium: { fontFamily: "PlusJakartaSans-Medium", fontWeight: "500" },
  bold: { fontFamily: "PlusJakartaSans-SemiBold", fontWeight: "600" },
  heavy: { fontFamily: "PlusJakartaSans-Bold", fontWeight: "700" },
},
```

### Step 6: Wire Default Typography (`ThemedText`)
In `apps/mobile/src/components/ui/themed-text.tsx`, map weight variants (`default`, `subtitle`, `title`) to the explicit font family classes (`font-sans`, `font-sans-semibold`, `font-display`) so all text surfaces adopt the font consistently without Android synthetic-bold fallback.

---

## 3. Implementation Checklist

- [ ] Font license verified for mobile app embedding (e.g., SIL OFL / Apache 2.0 / commercial).
- [ ] Discrete `.ttf` weight files placed in `apps/mobile/assets/fonts/`.
- [ ] Filenames match each font's internal PostScript name (`fc-scan` verified).
- [ ] `expo-font` plugin entry added to `apps/mobile/app.json`.
- [ ] `@theme` tokens updated in `apps/mobile/src/global.css`.
- [ ] `MyTheme.fonts` updated in `apps/mobile/src/app/_layout.tsx`.
- [ ] `ThemedText` default/heading variants mapped to explicit weight font families.
- [ ] Prebuild & native build executed (`expo prebuild` + Gradle/EAS build) — **not OTA**.
- [ ] Verified on-device on Android & iOS in both light and dark modes (headers, note titles, markdown body, and bottom sheets).
