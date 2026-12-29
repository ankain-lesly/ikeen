# Mobile Native Headers & Root Stack Routing Guide (`apps/mobile`)

This document defines the canonical navigation structure and native header pattern for **iKeen Mobile** (Expo SDK 57 / Expo Router v57 / React Native 0.86). **All new mobile screens must follow these rules.**

---

## 1. Root `<Stack>` vs. `(drawer)` Routing Architecture

In commit `08d8470`, workspace routes were restructured out of `(drawer)/` directly onto the root `<Stack>` (`apps/mobile/src/app/_layout.tsx`) to guarantee predictable Android hardware-back and iOS swipe-back behavior.

### Route Topology

```text
apps/mobile/src/app/
├── _layout.tsx                     # Root <Stack> (owns all pushed workspace routes & back stack)
├── index.tsx                       # Onboarding
├── (auth)/                         # Auth modal screens
├── (drawer)/
│   ├── _layout.tsx                 # Drawer wraps ONLY (tabs) — never pushed workspace screens
│   └── (tabs)/
│       ├── _layout.tsx             # Tab bar + shared <AppBackgroundSurface />
│       ├── home.tsx                # Home tab
│       ├── notes/                  # Nested Stack for Notes & Folders tabs
│       │   ├── _layout.tsx
│       │   ├── index.tsx           # My Notes
│       │   └── folders.tsx         # Folders
│       └── profile/                # Nested Stack for Profile & Admin/Diagnostics
│           ├── _layout.tsx
│           ├── index.tsx
│           ├── audit.tsx
│           ├── dev-storage.tsx
│           ├── media-outbox.tsx
│           └── sync-outbox.tsx
├── notes/                          # Pushed on root <Stack>
│   ├── _layout.tsx
│   ├── create.tsx
│   ├── create-folder.tsx           # formSheet
│   ├── trash.tsx
│   └── [id]/
│       ├── index.tsx               # NoteDetailScreen (lock gate -> NoteEditor)
│       ├── history.tsx
│       └── history/[version].tsx
├── folders/[id].tsx                # Pushed on root <Stack>
├── agent/                          # Pushed on root <Stack>
├── library.tsx                     # Pushed on root <Stack>
├── search.tsx                      # Pushed on root <Stack>
├── reminders.tsx                   # Pushed on root <Stack>
├── scratchpad.tsx                  # Pushed on root <Stack>
├── feedback.tsx                    # Pushed on root <Stack>
├── expo-sharing.tsx                # Pushed on root <Stack>
└── s/[slug].tsx                    # Pushed on root <Stack>
```

### Why This Structure Matters
- **Single predictable back stack**: When workspace routes lived inside `(drawer)/`, navigating from a Drawer item or Tab into `/notes/[id]` or `/reminders` trapped screens inside Drawer history, causing Android hardware Back and header Back buttons to jump unexpectedly or exit the app.
- **Rule for new routes**:
  - **Tab root or sub-tab screen** → place inside `(drawer)/(tabs)/<tab>/`.
  - **Any pushed workspace screen, detail view, or modal/formSheet** → place directly under `apps/mobile/src/app/` and register in `apps/mobile/src/app/_layout.tsx` root `<Stack>`. Never add pushed screens inside `(drawer)/`.

---

## 2. Native Expo Router Header Setup

**Never build custom JS header bars (`<View className="flex-row items-center pt-safe ...">`)** for screen navigation. Always configure the native header via `<Stack.Screen options={{ ... }} />`.

### Base Pattern (Transparent Header + `<AppBackgroundSurface />`)

For workspace screens that show the user's wallpaper/gradient continuously behind the status bar and header:

```tsx
import { Platform, Pressable, View } from "react-native";
import { Stack } from "expo-router";
import { useHeaderHeight } from "expo-router/build/react-navigation/elements";
import { Sparkles } from "lucide-react-native";
import { AppBackgroundSurface } from "@/components/notes/background-canvas";
import { useTheme } from "@/hooks/use-theme";

export default function ExampleScreen() {
  const colors = useTheme();
  const headerHeight = useHeaderHeight();

  return (
    <View className="flex-1">
      <Stack.Screen
        options={{
          headerShown: true,
          headerTransparent: true,
          headerStyle: { backgroundColor: "transparent" },
          title: "Example",
          ...(Platform.OS === "android"
            ? {
                headerRight: () => (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Ask iKeen AI"
                    hitSlop={6}
                    onPress={handleAction}
                    className="p-2 rounded-full active:opacity-60">
                    <Sparkles size={20} color={colors.text} />
                  </Pressable>
                ),
              }
            : {}),
        }}
      />

      {Platform.OS === "ios" && (
        <Stack.Toolbar placement="right" tintColor={colors.text}>
          <Stack.Toolbar.Button icon="sparkles" onPress={handleAction} />
        </Stack.Toolbar>
      )}

      <AppBackgroundSurface />
      <View className="flex-1" style={{ paddingTop: headerHeight }}>
        {/* Screen content */}
      </View>
    </View>
  );
}
```

### Key Rules
1. **Top Inset**: Always import `useHeaderHeight` from `"expo-router/build/react-navigation/elements"` and apply `paddingTop: headerHeight` to the content container (or `contentContainerStyle` on `ScrollView` / `FlatList` / `FlashList`).
2. **Root Stack Defaults** (`apps/mobile/src/app/_layout.tsx`):
   - `headerTintColor: colors.text`
   - `headerShadowVisible: false`
   - `headerBackButtonDisplayMode: "minimal"`
   - Keep `MyTheme.colors.background = colors.background` (opaque — never `"transparent"`).
3. **Opaque Headers**: Utility/diagnostic screens without `<AppBackgroundSurface />` (e.g. `dev-storage.tsx`, `media-outbox.tsx`, `create-folder.tsx` formSheet) omit `headerTransparent: true` and do not need `paddingTop: headerHeight`.

---

## 3. Platform-Split Right Actions (Why Android Uses `headerRight`)

On **iOS**, `<Stack.Toolbar placement="right" tintColor={colors.text}>` renders native `UIBarButtonItem` / Liquid Glass buttons with SF Symbols.

On **Android (Expo SDK 57)**, `react-native-screens` has no native `headerRightItems` API, so `expo-router` bridges `<Stack.Toolbar>` into `headerRight` via `@expo/ui/jetpack-compose` `<Host matchContents><Row><IconButton><Icon /></IconButton></Row></Host>`. On `headerTransparent: true` screens, Compose `<Icon>` inside Android `CustomToolbar` can fail to render visibly while `<IconButton>` remains clickable (and upstream Android Compose issues `expo/expo#55172` and `#51316` remain open even in SDK 58).

**Standard iKeen Pattern:**
- **iOS (`Platform.OS === "ios"`)**: `<Stack.Toolbar placement="right" tintColor={colors.text}>` with SF Symbol string names (no `@expo/material-symbols/*.xml` imports needed on transparent-header screens).
- **Android (`Platform.OS === "android"`)**: `headerRight` with borderless Lucide `<Pressable className="p-2 rounded-full active:opacity-60" hitSlop={6}>` buttons (`size={20}`, `color={colors.text}`, `gap-1` for multi-action rows).
- **Menus / Sheets**: Trigger `OptionSheet` (or `<NotesOptionsDropdown variant="sheet" hideTrigger isExpanded={...} setIsExpanded={...} />`) from both the Android `MoreHorizontal` button and the iOS `ellipsis.circle` toolbar button.

---

## 4. New Screen Checklist

- [ ] Route placed on root `<Stack>` (`apps/mobile/src/app/`) unless it is a tab root inside `(drawer)/(tabs)/`.
- [ ] Uses `<Stack.Screen options={{ headerShown: true, ... }} />` — zero custom JS header bars.
- [ ] If using `headerTransparent: true`, mounts `<AppBackgroundSurface />` and offsets content by `useHeaderHeight()`.
- [ ] Transparent header right actions use the iOS `<Stack.Toolbar>` / Android `headerRight` Lucide platform split with `accessibilityRole="button"` and `accessibilityLabel`.
- [ ] Verified in both **light and dark mode** plus Android hardware back navigation.
