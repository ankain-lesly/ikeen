import { useState } from "react";
import { Platform, Pressable, ScrollView, Text, View } from "react-native";
import { Stack, router } from "expo-router";
import { useHeaderHeight } from "expo-router/build/react-navigation/elements";
import {
  Archive,
  Clock,
  FolderInput,
  Info,
  MoreHorizontal,
  Pin,
  Share2,
  Sparkles,
  Trash2,
} from "lucide-react-native";
import { AppBackgroundSurface } from "@/components/notes/background-canvas";
import { AppSwitch } from "@/components/ui/app-switch";
import { OptionSheet, type SheetAction } from "@/components/ui/option-sheet";
import { ThemedText } from "@/components/ui/themed-text";
import { useTheme } from "@/hooks/use-theme";
import { useAuthStore } from "@/lib/auth/auth-store";
import * as Haptics from "@/lib/haptics";
import { toast } from "@/lib/toast";

/**
 * Admin-only interactive demo screen comparing Option 2 (<Stack.Toolbar> with
 * native SF Symbols / Material Symbols) against NoteEditor's Option 1 (headerRight).
 */
export default function NativeHeaderDemoScreen() {
  const colors = useTheme();
  const headerHeight = useHeaderHeight();
  const user = useAuthStore((s) => s.user);

  const [isTransparent, setIsTransparent] = useState(true);
  const [isPinned, setIsPinned] = useState(false);
  const [isOptionsOpen, setIsOptionsOpen] = useState(false);

  if (user?.type !== "admin") {
    return (
      <View className="flex-1 bg-background items-center justify-center px-6">
        <Stack.Screen options={{ headerShown: true, title: "Restricted" }} />
        <Text className="text-sm text-text-secondary">Admin access only.</Text>
      </View>
    );
  }

  const sheetActions: SheetAction[] = [
    {
      label: isPinned ? "Unpin Note" : "Pin Note",
      icon: (
        <Pin
          size={18}
          color={isPinned ? colors.primary : colors.textSecondary}
          fill={isPinned ? colors.primary : "transparent"}
        />
      ),
      onPress: () => {
        setIsOptionsOpen(false);
        setIsPinned((v) => !v);
      },
    },
    {
      label: "Archive",
      icon: <Archive size={18} color={colors.textSecondary} />,
      onPress: () => {
        setIsOptionsOpen(false);
        toast.info("Demo action", "Archive pressed");
      },
    },
    {
      label: "Share",
      icon: <Share2 size={18} color={colors.textSecondary} />,
      onPress: () => {
        setIsOptionsOpen(false);
        toast.info("Demo action", "Share pressed");
      },
    },
    {
      label: "Move to Folder",
      icon: <FolderInput size={18} color={colors.textSecondary} />,
      onPress: () => {
        setIsOptionsOpen(false);
        toast.info("Demo action", "Move to Folder pressed");
      },
    },
    {
      label: "Info",
      icon: <Info size={18} color={colors.textSecondary} />,
      onPress: () => {
        setIsOptionsOpen(false);
        toast.info("Demo action", "Info pressed");
      },
    },
    {
      label: "Delete Note",
      icon: <Trash2 size={18} color="#ef4444" />,
      color: "#ef4444",
      onPress: () => {
        setIsOptionsOpen(false);
        toast.info("Demo action", "Delete pressed");
      },
    },
  ];

  return (
    <View className="flex-1 bg-background">
      <Stack.Screen
        options={{
          headerShown: true,
          headerTransparent: isTransparent,
          headerStyle: {
            backgroundColor: isTransparent ? "transparent" : colors.background,
          },
          title: "Header Demo",
          ...(Platform.OS === "android"
            ? {
                headerRight: () => (
                  <View className="flex-row items-center gap-1">
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={isPinned ? "Unpin" : "Pin"}
                      hitSlop={6}
                      onPress={() => {
                        Haptics.selectionAsync();
                        setIsPinned((prev) => !prev);
                        toast.info(isPinned ? "Unpinned" : "Pinned");
                      }}
                      className="p-2 rounded-full active:opacity-60">
                      <Pin
                        size={20}
                        color={isPinned ? colors.primary : colors.text}
                        fill={isPinned ? colors.primary : "none"}
                      />
                    </Pressable>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="Ask iKeen AI"
                      hitSlop={6}
                      onPress={() => {
                        Haptics.selectionAsync();
                        toast.info("Ask iKeen AI", "Triggered from headerRight");
                      }}
                      className="p-2 rounded-full active:opacity-60">
                      <Sparkles size={20} color={colors.text} />
                    </Pressable>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="Version History"
                      hitSlop={6}
                      onPress={() => {
                        Haptics.selectionAsync();
                        toast.info(
                          "Version History",
                          "Triggered from headerRight",
                        );
                      }}
                      className="p-2 rounded-full active:opacity-60">
                      <Clock size={20} color={colors.text} />
                    </Pressable>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="More options"
                      hitSlop={6}
                      onPress={() => {
                        Haptics.selectionAsync();
                        setIsOptionsOpen(true);
                      }}
                      className="p-2 rounded-full active:opacity-60">
                      <MoreHorizontal size={20} color={colors.text} />
                    </Pressable>
                  </View>
                ),
              }
            : {}),
        }}
      />

      {Platform.OS === "ios" && (
        <Stack.Toolbar placement="right" tintColor={colors.text}>
          <Stack.Toolbar.Button
            tintColor={isPinned ? colors.primary : colors.text}
            icon={isPinned ? "pin.fill" : "pin"}
            onPress={() => {
              Haptics.selectionAsync();
              setIsPinned((prev) => !prev);
              toast.info(isPinned ? "Unpinned" : "Pinned");
            }}
          />
          <Stack.Toolbar.Button
            icon="sparkles"
            onPress={() => {
              Haptics.selectionAsync();
              toast.info("Ask iKeen AI", "Triggered from Stack.Toolbar");
            }}
          />
          <Stack.Toolbar.Button
            icon="clock"
            onPress={() => {
              Haptics.selectionAsync();
              toast.info("Version History", "Triggered from Stack.Toolbar");
            }}
          />
          <Stack.Toolbar.Button
            icon="ellipsis.circle"
            onPress={() => {
              Haptics.selectionAsync();
              setIsOptionsOpen(true);
            }}
          />
        </Stack.Toolbar>
      )}

      <AppBackgroundSurface />

      <ScrollView
        className="flex-1 px-5"
        contentContainerStyle={{
          paddingTop: isTransparent ? headerHeight + 16 : 16,
          paddingBottom: 48,
          gap: 16,
        }}>
        <View className="gap-1">
          <ThemedText className="text-2xl font-bold text-text tracking-tight">
            Option 2: Stack.Toolbar
          </ThemedText>
          <Text className="text-sm text-text-secondary leading-5">
            Compare native Expo SDK 57 Stack.Toolbar icons (Pin, AI, History,
            More → OptionSheet) against NoteEditor&apos;s headerRight layout.
          </Text>
        </View>

        <View className="rounded-2xl bg-card border border-border overflow-hidden">
          <View className="p-4 flex-row items-center justify-between">
            <View className="flex-1 pr-3">
              <Text className="text-sm font-semibold text-text">
                Transparent Header
              </Text>
              <Text className="text-xs text-text-secondary mt-0.5">
                {isTransparent
                  ? "Wallpaper bleeds behind native toolbar"
                  : "Solid themed background"}
              </Text>
            </View>
            <AppSwitch
              value={isTransparent}
              onValueChange={(val) => {
                Haptics.selectionAsync();
                setIsTransparent(val);
              }}
            />
          </View>

          <View className="h-px bg-border/60 mx-4" />

          <View className="p-4 flex-row items-center justify-between">
            <View className="flex-1 pr-3">
              <Text className="text-sm font-semibold text-text">
                Pinned State
              </Text>
              <Text className="text-xs text-text-secondary mt-0.5">
                Current state: {isPinned ? "Pinned" : "Unpinned"}
              </Text>
            </View>
            <AppSwitch
              value={isPinned}
              onValueChange={(val) => {
                Haptics.selectionAsync();
                setIsPinned(val);
              }}
            />
          </View>
        </View>

        <View className="p-4 rounded-2xl bg-card/80 border border-border gap-2">
          <View className="flex-row items-center gap-2">
            <Clock size={15} color={colors.primary} />
            <Text className="text-xs font-semibold uppercase tracking-wider text-text-secondary">
              Evaluation Notes
            </Text>
          </View>
          <Text className="text-xs text-text-secondary leading-5">
            • Tap the top-right native icons to verify hit targets, native
            Material ripple / iOS glass, and OptionSheet presentation.{"\n"}
            • Note: Android Material Symbols do not swap tint/fill dynamically
            like Lucide Pin in headerRight.
          </Text>
        </View>

        <Pressable
          onPress={() => router.back()}
          className="h-11 rounded-xl bg-background-element border border-border items-center justify-center active:opacity-75">
          <Text className="text-sm font-medium text-text">Back to Profile</Text>
        </Pressable>
      </ScrollView>

      <OptionSheet
        isPresented={isOptionsOpen}
        onDismiss={() => setIsOptionsOpen(false)}
        title="Demo Note Options"
        actions={sheetActions}
      />
    </View>
  );
}
