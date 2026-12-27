import React, { useMemo, useRef, useState } from "react";
import { Platform, View, Pressable, ScrollView } from "react-native";
import { type Href, useRouter } from "expo-router";
import Animated, { FadeIn, FadeOut } from "react-native-reanimated";
import {
  Archive,
  Bell,
  Folder,
  FolderOpen,
  ListOrdered,
  Pin,
  Plus,
  Search,
  Sparkles,
  StickyNote,
  X,
} from "lucide-react-native";
import { useTheme } from "@/hooks/use-theme";
import { ThemedText } from "../ui/themed-text";
import { ListNotesOptions } from "@/lib/types/notes";
import { useLiveFolders } from "@/lib/queries/folders";
import * as Haptics from "@/lib/haptics";
import { useFeatureSheet } from "@/lib/settings/feature-discovery-store";

interface NotesHeaderProps {
  onOpenFilter: () => void;
  filter: ListNotesOptions;
  hasActiveFilters: boolean;
  updateFilter: (filter: ListNotesOptions) => void;
}

const CHIP_STAGGER_MS = 24;
const CHIP_ENTER_MS = 160;
const CHIP_EXIT_MS = 90;

export function NotesHeader({
  filter,
  updateFilter,
}: NotesHeaderProps) {
  const router = useRouter();
  const colors = useTheme();
  const { triggerFeature } = useFeatureSheet();
  const scrollRef = useRef<ScrollView>(null);

  const [isFolderMode, setIsFolderMode] = useState(false);
  const [hasToggledMode, setHasToggledMode] = useState(false);

  const { data: folders = [] } = useLiveFolders();
  const unlockedFolders = useMemo(
    () =>
      folders
        .filter((f) => !f.isLocked)
        .sort((a, b) => (b.noteCount ?? 0) - (a.noteCount ?? 0)),
    [folders],
  );

  const handleNavigateScratchpad = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    router.push("/scratchpad");
    triggerFeature("scratchpad");
  };

  const handleNavigateSearch = () => {
    router.push("/search" as Href);
  };

  const handleNavigateAI = () => {
    router.push("/agent");
  };

  const handleToggleFolderMode = () => {
    void Haptics.selectionAsync();
    setHasToggledMode(true);
    scrollRef.current?.scrollTo({ x: 0, animated: false });

    if (isFolderMode) {
      setIsFolderMode(false);
      updateFilter({
        ...filter,
        folderId: undefined,
      });
    } else {
      setIsFolderMode(true);
      updateFilter({
        ...filter,
        pinnedOnly: false,
        includeArchived: false,
        archivedOnly: false,
        remindersOnly: false,
        folderId: undefined,
      });
    }
  };

  const handleSelectFolder = (folderId: string | undefined) => {
    void Haptics.selectionAsync();
    updateFilter({
      ...filter,
      pinnedOnly: false,
      includeArchived: false,
      archivedOnly: false,
      remindersOnly: false,
      folderId,
    });
  };

  const isRemindersActive = filter.remindersOnly === true;
  const isPinnedActive = filter.pinnedOnly === true && !isRemindersActive;
  const isArchivedActive =
    (filter.archivedOnly === true ||
      (filter.includeArchived === true && !filter.pinnedOnly)) &&
    !isRemindersActive;
  const isRecentActive =
    !isPinnedActive && !isArchivedActive && !isRemindersActive;

  const applyView = (view: {
    pinnedOnly: boolean;
    includeArchived: boolean;
    archivedOnly: boolean;
    remindersOnly?: boolean;
  }) => {
    void Haptics.selectionAsync();
    updateFilter({
      ...filter,
      folderId: undefined,
      pinnedOnly: view.pinnedOnly,
      includeArchived: view.includeArchived,
      archivedOnly: view.archivedOnly,
      remindersOnly: view.remindersOnly ?? false,
    });
  };

  const chipEntering = (index: number) =>
    hasToggledMode
      ? FadeIn.delay(Math.min(index, 8) * CHIP_STAGGER_MS).duration(
          CHIP_ENTER_MS,
        )
      : undefined;

  const chipExiting = FadeOut.duration(CHIP_EXIT_MS);

  const defaultTabs = [
    {
      id: "recent",
      label: "Recent",
      accessibilityLabel: "Recent notes",
      isActive: isRecentActive,
      Icon: ListOrdered,
      onPress: () =>
        applyView({
          pinnedOnly: false,
          includeArchived: false,
          archivedOnly: false,
          remindersOnly: false,
        }),
    },
    {
      id: "pinned",
      label: "Pinned",
      accessibilityLabel: "Pinned notes",
      isActive: isPinnedActive,
      Icon: Pin,
      onPress: () =>
        applyView({
          pinnedOnly: true,
          includeArchived: false,
          archivedOnly: false,
          remindersOnly: false,
        }),
    },
    {
      id: "archived",
      label: "Archived",
      accessibilityLabel: "Archived notes",
      isActive: isArchivedActive,
      Icon: Archive,
      onPress: () =>
        applyView({
          pinnedOnly: false,
          includeArchived: true,
          archivedOnly: true,
          remindersOnly: false,
        }),
    },
    {
      id: "reminders",
      label: "Reminders",
      accessibilityLabel: "Reminders notes",
      isActive: isRemindersActive,
      Icon: Bell,
      onPress: () =>
        applyView({
          pinnedOnly: false,
          includeArchived: false,
          archivedOnly: false,
          remindersOnly: !isRemindersActive,
        }),
    },
  ];

  return (
    <View className="pb-3">
      {/* Top Header */}
      <View className="flex-row items-center justify-between px-4 pb-2">
        <ThemedText type="title" className="text-xl">
          My Notes
        </ThemedText>

        {/* Action Cluster: Folder Filter -> Scratchpad (iOS) -> Search -> AI */}
        <View className="px-2 rounded-full flex-row items-center gap-6">
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={
              isFolderMode ? "Exit folder filter" : "Filter by folder"
            }
            accessibilityState={{ selected: isFolderMode }}
            hitSlop={8}
            onPress={handleToggleFolderMode}
            className="items-center justify-center rounded-full">
            {isFolderMode ? (
              <FolderOpen size={22} color={colors.primary} strokeWidth={2.2} />
            ) : (
              <Folder size={22} color={colors.text} strokeWidth={2} />
            )}
          </Pressable>

          {Platform.OS === "ios" && (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Open scratchpad"
              hitSlop={8}
              onPress={handleNavigateScratchpad}
              className="items-center justify-center rounded-full">
              <StickyNote size={22} color={colors.text} strokeWidth={2} />
            </Pressable>
          )}

          {/* Search Navigation Trigger */}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Search notes"
            hitSlop={8}
            onPress={handleNavigateSearch}
            className="items-center justify-center rounded-full">
            <Search size={22} color={colors.text} strokeWidth={2} />
          </Pressable>

          {/* AI Agent Navigation Trigger */}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Open AI agent"
            hitSlop={8}
            onPress={handleNavigateAI}
            className="items-center justify-center rounded-full">
            <Sparkles size={22} color={colors.primary} strokeWidth={2.2} />
          </Pressable>
        </View>
      </View>

      {/* Segmented Filter Pills Row */}
      <View className="flex-row items-center pl-4">
        {/* Pinned Left Folder Mode Toggle / Exit Pill */}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={
            isFolderMode ? "Exit folder filter" : "Filter by folder"
          }
          hitSlop={6}
          onPress={handleToggleFolderMode}
          className={`flex-row items-center justify-center size-9 rounded-full border ${
            !isFolderMode
              ? "border-2 bg-transparent border-red-600"
              : "border-0 bg-red-600"
          }`}>
          <Folder
            size={18}
            fill={isFolderMode ? colors.textSecondary : "#f20000"}
            color={isFolderMode ? colors.textSecondary : "#f20000"}
            strokeWidth={2}
            
          />
        </Pressable>

        {/* Subtle Divider */}
        <View className="w-0.5 rounded-xl h-4 bg-foreground/50 mx-2" />

        {/* Scrollable Mode Pills */}
        <ScrollView
          ref={scrollRef}
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerClassName="gap-1.5 pr-4 items-center">
          {isFolderMode ? (
            <>
              {/* All Folders Pill */}
              <Animated.View
                key="folder-all"
                entering={chipEntering(0)}
                exiting={chipExiting}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="All notes"
                  accessibilityState={{
                    selected: filter.folderId === undefined,
                  }}
                  onPress={() => handleSelectFolder(undefined)}
                  className={`flex-row items-center gap-1.5 px-3 py-0.5 rounded-full border ${
                    filter.folderId === undefined
                      ? "bg-foreground border-foreground"
                      : "border-background-selected"
                  }`}>
                  <ThemedText
                    className={`text-xs font-semibold ${
                      filter.folderId === undefined
                        ? "text-background"
                        : "text-text"
                    }`}>
                    All
                  </ThemedText>
                </Pressable>
              </Animated.View>

              {/* Unlocked Folder Pills */}
              {unlockedFolders.map((folder, index) => {
                const isSelected = filter.folderId === folder.id;
                const dotColor =
                  folder.color ||
                  (isSelected ? colors.background : colors.textSecondary);

                return (
                  <Animated.View
                    key={`folder-${folder.id}`}
                    entering={chipEntering(index + 1)}
                    exiting={chipExiting}>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`${folder.name} folder`}
                      accessibilityState={{ selected: isSelected }}
                      onPress={() => handleSelectFolder(folder.id)}
                      className={`flex-row items-center gap-1.5 px-3 py-0.5 rounded-full border ${
                        isSelected
                          ? "bg-foreground border-foreground"
                          : "border-background-selected"
                      }`}>
                      <View
                        className="w-2 h-2 rounded-full"
                        style={{ backgroundColor: dotColor }}
                      />
                      <ThemedText
                        numberOfLines={1}
                        className={`text-xs font-semibold max-w-[140px] ${
                          isSelected ? "text-background" : "text-text"
                        }`}>
                        {folder.name}
                      </ThemedText>
                      <ThemedText
                        className={`text-[11px] font-mono ${
                          isSelected
                            ? "text-background/75"
                            : "text-text-secondary"
                        }`}>
                        {folder.noteCount ?? 0}
                      </ThemedText>
                    </Pressable>
                  </Animated.View>
                );
              })}

              {/* Empty state: quick action to create first folder */}
              {unlockedFolders.length === 0 && (
                <Animated.View
                  key="folder-create"
                  entering={chipEntering(1)}
                  exiting={chipExiting}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Create new folder"
                    onPress={() => {
                      void Haptics.selectionAsync();
                      router.push("/notes/create-folder");
                    }}
                    className="flex-row items-center gap-1 px-3 py-0.5 rounded-full border border-dashed border-border">
                    <Plus size={12} color={colors.textSecondary} />
                    <ThemedText className="text-xs font-medium text-text-secondary">
                      New Folder
                    </ThemedText>
                  </Pressable>
                </Animated.View>
              )}
            </>
          ) : (
            defaultTabs.map((tab, index) => {
              const TabIcon = tab.Icon;
              return (
                <Animated.View
                  key={`default-${tab.id}`}
                  entering={chipEntering(index)}
                  exiting={chipExiting}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={tab.accessibilityLabel}
                    accessibilityState={{ selected: tab.isActive }}
                    onPress={tab.onPress}
                    className={`flex-row items-center gap-1.5 px-3 py-0.5 rounded-full border ${
                      tab.isActive
                        ? "bg-foreground border-foreground"
                        : "border-background-selected"
                    }`}>
                    <TabIcon
                      size={12}
                      color={
                        tab.isActive ? colors.background : colors.textSecondary
                      }
                    />
                    <ThemedText
                      className={`text-xs font-semibold ${
                        tab.isActive ? "text-background" : "text-text"
                      }`}>
                      {tab.label}
                    </ThemedText>
                  </Pressable>
                </Animated.View>
              );
            })
          )}
        </ScrollView>
      </View>
    </View>
  );
}
