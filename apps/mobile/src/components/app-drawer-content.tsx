import { useCallback, useMemo } from "react";
import {
  NativeScrollEvent,
  NativeSyntheticEvent,
  TouchableOpacity,
  View,
} from "react-native";
import { DrawerContentScrollView } from "expo-router/drawer";
import { router } from "expo-router";
import {
  Bell,
  CalendarClock,
  FileText,
  Folder,
  Images,
  MessageSquare,
  Moon,
  Search,
  Sparkles,
  StickyNote,
  Sun,
} from "lucide-react-native";

import {
  DrawerNavItemProps,
  DrawerNavSection,
} from "@/components/drawer-nav-items";
import { ThemedText } from "@/components/ui/themed-text";
import { NewBadge } from "@/components/ui/new-badge";
import { useFeatureSheet } from "@/lib/settings/feature-discovery-store";
import { useSettingsStore } from "@/lib/settings/settings-store";
import { useTheme } from "@/hooks/use-theme";
import { useLiveFolders } from "@/lib/queries/folders";
import { useInfiniteRecentNotes, useNotesStats } from "@/lib/queries/notes";
import { RecentNotes } from "@/components/recent-notes";
import { HeaderGradient, useHeaderInset } from "@/hooks/use-header-inset";

export function AppDrawerContent(props: any) {
  const colors = useTheme();
  const { theme, setTheme } = useSettingsStore();
  const { triggerFeature } = useFeatureSheet();

  // Optimized, lightweight reactive queries
  const { activeCount, remindersCount } = useNotesStats();
  const { data: folders = [] } = useLiveFolders();
  const foldersCount = folders.length;

  // Progressive infinite recent notes feed
  const recentNotesPagination = useInfiniteRecentNotes(15);

  // Trigger pagination on user drag release or momentum settle near bottom
  const handleScrollEnd = useCallback(
    (event: NativeSyntheticEvent<NativeScrollEvent>) => {
      const { layoutMeasurement, contentOffset, contentSize } =
        event.nativeEvent;
      const paddingToBottom = 80;
      const isNearBottom =
        layoutMeasurement.height + contentOffset.y >=
        contentSize.height - paddingToBottom;

      if (
        isNearBottom &&
        recentNotesPagination.hasMore &&
        !recentNotesPagination.isLoadingMore
      ) {
        recentNotesPagination.loadMore();
      }
    },
    [recentNotesPagination],
  );

  const closeDrawer = useCallback(() => {
    props.navigation?.closeDrawer?.();
  }, [props.navigation]);

  // Navigation Items
  const navItems: DrawerNavItemProps[] = useMemo(
    () => [
      {
        name: "Notes",
        icon: FileText,
        path: "/notes",
        badge: activeCount,
      },
      {
        name: "Scratchpad",
        icon: StickyNote,
        onPress: () => {
          closeDrawer();
          router.push("/scratchpad");
          triggerFeature("scratchpad");
        },
        badge: <NewBadge featureId="scratchpad" />,
      },
      {
        name: "Folders",
        icon: Folder,
        path: "/folders",
        badge: foldersCount,
      },
      {
        name: "Reminders",
        icon: Bell,
        path: "/reminders",
        badge: remindersCount > 0 ? remindersCount : undefined,
      },
      {
        name: "Library",
        icon: Images,
        onPress: () => {
          closeDrawer();
          router.push("/library?scope=notes");
          triggerFeature("library");
        },
        badge: <NewBadge featureId="library" />,
      },
      {
        name: "Chat",
        icon: Sparkles,
        path: "/agent",
        badge: "AI",
      },
      {
        name: "Scheduled",
        icon: CalendarClock,
        path: "/scheduled",
      },
      {
        name: "Send Feedback",
        icon: MessageSquare,
        onPress: () => {
          closeDrawer();
          router.push("/feedback");
          triggerFeature("feedback");
        },
        badge: <NewBadge featureId="feedback" />,
      },
      // {
      //   name: "Recycle Bin",
      //   icon: Trash2,
      //   path: "/notes/trash",
      //   badge: trashNotesCount > 0 ? trashNotesCount : undefined,
      // },
    ],
    [activeCount, closeDrawer, foldersCount, remindersCount, triggerFeature],
  );
 
  const { insetHeight, height } = useHeaderInset(40);

  return (
    <View className="flex-1 bg-background">
      {/* Clean Header: iKeen only, no border, no version, no sparkle */}
      <View className="absolute top-0 w-full z-20 pt-safe">
        {/* Gradient */}
        <HeaderGradient
          featherOffset={2}
          colors={[colors.background, colors.background, "transparent"]}
          locations={[0.0, 0.35, 1]}
        />
        {/* Header */}
        <View
          className="px-5 flex-row items-center justify-between relative"
          style={{
            height,
          }}>
          <ThemedText type="title" className="font-normal">
            iKeen
          </ThemedText>

          <View className="px-3 flex-row items-center gap-4 rounded-full">
            {/* Search Button */}
            <TouchableOpacity
              onPress={() => {
                closeDrawer();
                router.push("/search");
              }}
              hitSlop={8}
              accessibilityLabel="Search notes">
              <Search size={20} color={colors.text} />
            </TouchableOpacity>

            {/* Theme Toggle Button */}
            <TouchableOpacity
              onPress={() => {
                const nextTheme = theme === "dark" ? "light" : "dark";
                setTheme(nextTheme);
              }}
              hitSlop={8}
              accessibilityLabel="Toggle Theme">
              {theme === "dark" ? (
                <Sun size={20} color={colors.text} />
              ) : (
                <Moon size={20} color={colors.text} />
              )}
            </TouchableOpacity>
          </View>
        </View>
      </View>

      <DrawerContentScrollView
        {...props}
        onScrollEndDrag={handleScrollEnd}
        onMomentumScrollEnd={handleScrollEnd}
        scrollEventThrottle={16}
        contentContainerStyle={{
          paddingTop: insetHeight,
          paddingBottom: 100,
        }}
        showsVerticalScrollIndicator={false}
        className="flex-1">
        {/* Navigation Section */}
        <View className="px-2 pt-4">
          <DrawerNavSection
            title="Browse"
            items={navItems}
            onSelect={closeDrawer}
          />
        </View>

        {/* Dedicated Recent Notes Component with Infinite Rendering */}
        <RecentNotes
          pagination={recentNotesPagination}
          onSelect={closeDrawer}
        />
      </DrawerContentScrollView>
    </View>
  );
}
