import React, { useEffect } from "react";
import {
  BackHandler,
  View,
  TouchableOpacity,
  Platform,
  Pressable,
  Text,
  StyleSheet,
} from "react-native";
import { Tabs, useRouter } from "expo-router";
import { SymbolView, SFSymbol, AndroidSymbol } from "expo-symbols";
import { useTheme } from "@/hooks/use-theme"; // Replace with your actual theme hook path
import { useSpeedDialFab } from "@/hooks/use-speed-dial";
import { BottomTabInset } from "@/constants/theme";
import { Plus, X } from "lucide-react-native";
import Animated, {
  FadeIn,
  FadeInDown,
  FadeOut,
  FadeOutDown,
} from "react-native-reanimated";
import { Card } from "./ui/card";
import DrawerLeft from "@/assets/svg/drawer-left.svg";
import ScratchpadIcon from "@/assets/svg/scratchpad.svg";
import { useDrawerActions } from "./drawer-nav-items";
import { LinearGradient } from "expo-linear-gradient";
import { hex2RGBA } from "@repo/utils";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import * as Haptics from "@/lib/haptics";
import { AudioRecordingSheet } from "@/components/notes/audio-recording-sheet";
import { NewBadge } from "@/components/ui/new-badge";
import { useFeatureSheet } from "@/lib/settings/feature-discovery-store";

// Explicitly type the icon manifest to lock down safety limits
interface SymbolConfiguration {
  iosIcon: SFSymbol;
  iosActiveIcon: SFSymbol;
  androidIcon: AndroidSymbol;
  androidActiveIcon: AndroidSymbol;
}

const ICON_MANIFEST: Record<string, SymbolConfiguration> = {
  home: {
    iosIcon: "house",
    iosActiveIcon: "house.fill",
    androidIcon: "home",
    androidActiveIcon: "home_filled",
  },
  notes: {
    iosIcon: "note.text",
    iosActiveIcon: "square.and.pencil",
    androidIcon: "edit_note",
    androidActiveIcon: "edit_note",
  },
  folders: {
    iosIcon: "folder",
    iosActiveIcon: "folder.circle",
    androidIcon: "folder",
    androidActiveIcon: "folder",
  },
  profile: {
    iosIcon: "person",
    iosActiveIcon: "person.fill",
    androidIcon: "person",
    androidActiveIcon: "account_circle",
  },
  default: {
    iosIcon: "person",
    iosActiveIcon: "person.fill",
    androidIcon: "person",
    androidActiveIcon: "account_circle",
  },
};

export default function AppTabs() {
  const colors = useTheme();
  const        insets=useSafeAreaInsets()

  return (
    <>
      <Tabs
        tabBar={({ state, descriptors, navigation }) => (
          <View className="absolute px-4 bottom-safe-offset-2 w-full flex-row items-center justify-between">
            {/* Scratchpad Shortcut */}
            <ScratchpadButton />

            {/* Tabs */}
            <Card
              className="h-12 px-4_ px-2 rounded-full flex-row items-center justify-between shadow-xl bg-background-element gap-2 overflow-visible"
              style={{
                ...Platform.select({
                  ios: {
                    shadowColor: "#000",
                    shadowOffset: { width: 0, height: 12 },
                    shadowOpacity: 0.12,
                    shadowRadius: 16,
                  },
                  android: {
                    elevation: 10,
                  },
                }),
              }}>
              {state.routes.map((route, index) => {
                const { options } = descriptors[route.key];
                const isFocused = state.index === index;

                // Resolve display strings following React Navigation overrides
                // const label =
                //   options.tabBarLabel !== undefined
                //     ? String(options.tabBarLabel)
                //     : options.title !== undefined
                //       ? options.title
                //       : route.name;

                // Gracefully resolve icons matching file filenames
                const symbolConfig =
                  ICON_MANIFEST[route.name] || ICON_MANIFEST["default"];

                const handlePress = () => {
                  const event = navigation.emit({
                    type: "tabPress",
                    target: route.key,
                    canPreventDefault: true,
                  });

                  if (!isFocused && !event.defaultPrevented) {
                    navigation.navigate(route.name, route.params);
                  }
                };

                return (
                  <React.Fragment key={index}>
                    <TouchableOpacity
                      key={route.key}
                      accessibilityState={isFocused ? { selected: true } : {}}
                      accessibilityLabel={options.tabBarAccessibilityLabel}
                      testID={options.tabBarButtonTestID}
                      onPress={handlePress}
                      activeOpacity={0.7}
                      className="size-10 items-center justify-center py-2 rounded-full bg-background-selected_">
                      {/* 
              Valid cross-platform typing shape matching the Expo SymbolView specifications.
              Web is intentionally omitted from the object structure.
            */}
                      <SymbolView
                        name={{
                          ios: isFocused
                            ? symbolConfig.iosActiveIcon
                            : symbolConfig.iosIcon,
                          android: isFocused
                            ? symbolConfig.androidActiveIcon
                            : symbolConfig.androidIcon,
                        }}
                        size={24}
                        tintColor={
                          isFocused ? colors.primary : colors.textSecondary
                        }
                        weight="medium"
                      />

                      {/* {tab.label ? (
                      <Text
                        className="text-[10px] font-medium mt-1 tracking-wide"
                        style={{
                          color: isActive ? colors.text : colors.textSecondary,
                        }}>
                        {tab.label}
                      </Text>
                    ) : null} */}
                    </TouchableOpacity>

                    {index === 1 && <SpeedDialPlusButton key="speed-dial" />}
                  </React.Fragment>
                );
              })}
            </Card>

            {/* Drawer */}
            <DrawerButton />
          </View>
        )}
        screenOptions={{
          headerShown: false,
          sceneStyle: { backgroundColor: "transparent" },
        }}
      />

      {/* Gradient */}
      <LinearGradient
        colors={[
          "transparent",
          hex2RGBA(colors.background, 0.45),
          hex2RGBA(colors.background, 0.8),
          hex2RGBA(colors.background, 0.95),
        ]}
        style={{
          position: "absolute",
          width: "100%",
          bottom: 0,
          height: insets.bottom
        }}
      />

      {/* Speed Dial Feed Menu */}
      <SpeedDialMenuToolbar />
    </>
  );
}

function ScratchpadButton() {
  const colors = useTheme();
  const router = useRouter();
  const { triggerFeature } = useFeatureSheet();

  const handleOpenScratchpad = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    router.push("/scratchpad");
    triggerFeature("scratchpad");
  };

  return (
    <TouchableOpacity
      accessibilityRole="button"
      accessibilityLabel="Open scratchpad"
      activeOpacity={0.75}
      onPress={handleOpenScratchpad}>
      <Card
        className="relative shrink-0 size-12 rounded-full items-center justify-center shadow-xl bg-background-element overflow-visible"
        style={{
          ...Platform.select({
            ios: {
              shadowColor: "#000",
              shadowOffset: { width: 0, height: 12 },
              shadowOpacity: 0.12,
              shadowRadius: 16,
            },
            android: {
              elevation: 10,
            },
          }),
        }}>
        <ScratchpadIcon width={20} height={20} color={colors.text} />
        <NewBadge featureId="scratchpad" compact isAbsolute />
      </Card>
    </TouchableOpacity>
  );
}

function DrawerButton() {
  // const colors = useTheme();
  const { openDrawer } = useDrawerActions();

  return (
    <TouchableOpacity onPress={openDrawer}>
      <Card className="shrink-0 size-12 rounded-full flex-row border-2 border-primary items-center justify-center shadow-xl bg-primary gap-2 overflow-visible">
        <DrawerLeft height={20} width={20} color={"white"} />
      </Card>
    </TouchableOpacity>
  );
}
/* Main Floating Trigger Button */

const SpeedDialPlusButton = () => {
  const { isMenuOpen, toggleMenu } = useSpeedDialFab();
  // const colors = useTheme();

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={isMenuOpen ? "Close create actions" : "Create"}
      onPress={() => toggleMenu()}
      className="size-12 rounded-full bg-amber-900 items-center justify-center shadow-lg active:scale-95 z-20 border-2 border-amber-800"
      style={{
        // shadowColor: colors.primary,
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.35,
        shadowRadius: 8,
        elevation: 6,
        transform: [{ translateY: -10 }],
      }}>
      {isMenuOpen ? (
        <X size={26} color="#ffffff" strokeWidth={2.4} />
      ) : (
        <Plus size={28} color="#ffffff" strokeWidth={2.4} />
      )}
    </Pressable>
  );
};

const SpeedDialMenuToolbar = () => {
  const colors = useTheme();
  const {
    isMenuOpen,
    toggleMenu,
    isAudioSheetOpen,
    closeAudioSheet,
    handleAudioFinished,
    options,
  } = useSpeedDialFab();

  useEffect(() => {
    if (!isMenuOpen) return;
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      toggleMenu();
      return true;
    });
    return () => sub.remove();
  }, [isMenuOpen, toggleMenu]);

  const handleAction = (action: () => void | Promise<void>) => {
    toggleMenu();
    void action();
  };

  return (
    <>
      {isMenuOpen && (
        <View
          style={StyleSheet.absoluteFill}
          className="z-10"
          pointerEvents="box-none">
          {/* 50% Dimmed Full-Screen Backdrop */}
          <Animated.View
            entering={FadeIn.duration(150)}
            exiting={FadeOut.duration(120)}
            style={StyleSheet.absoluteFill}
            className="bg-black/50">
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Close create actions"
              onPress={() => toggleMenu()}
              style={StyleSheet.absoluteFill}
            />
          </Animated.View>

          {/* Right-Aligned Speed Dial Stack (Icons First) */}
          <View
            style={{
              bottom: BottomTabInset,
            }}
            pointerEvents="box-none"
            className="absolute right-0 left-0 px-5 mb-3.5 z-20 items-end gap-2.5">
            {options.map((o, i) => {
              const isPrimary = o.label === "New Note";
              return (
                <Animated.View
                  key={o.label}
                  entering={FadeInDown.duration(160).delay(
                    (options.length - 1 - i) * 28,
                  )}
                  exiting={FadeOutDown.duration(120)}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={o.label}
                    onPress={() => handleAction(o.onPress)}
                    hitSlop={6}
                    className="active:scale-95">
                    <Card
                      className={`pl-2.5 pr-4 py-2 min-h-12 flex-row items-center gap-3 rounded-full border ${
                        isPrimary
                          ? "bg-background-element border-primary/60"
                          : "bg-background-element border-primary/25"
                      }`}
                      style={{
                        ...Platform.select({
                          ios: {
                            shadowColor: "#000",
                            shadowOffset: { width: 0, height: 6 },
                            shadowOpacity: 0.25,
                            shadowRadius: 12,
                          },
                          android: {
                            elevation: 8,
                          },
                        }),
                      }}>
                      <View
                        className={`size-8 rounded-full items-center justify-center ${
                          isPrimary ? "bg-primary" : "bg-primary/15"
                        }`}>
                        <o.icon
                          size={18}
                          color={isPrimary ? "#ffffff" : colors.primary}
                          strokeWidth={2.2}
                        />
                      </View>
                      <Text className="text-text font-semibold text-sm">
                        {o.label}
                      </Text>
                    </Card>
                  </Pressable>
                </Animated.View>
              );
            })}
          </View>
        </View>
      )}

      <AudioRecordingSheet
        visible={isAudioSheetOpen}
        onDismiss={closeAudioSheet}
        onFinished={(item) => void handleAudioFinished(item)}
      />
    </>
  );
};
