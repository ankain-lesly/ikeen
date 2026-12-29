import { useCallback, useState } from "react";
import {
  Alert,
  FlatList,
  Platform,
  Pressable,
  Text,
  TextInput,
  View,
} from "react-native";
import { Stack, router, type Href } from "expo-router";
import { useHeaderHeight } from "expo-router/build/react-navigation/elements";
import * as Haptics from "@/lib/haptics";
import {
  ArrowDownWideNarrow,
  ArrowUpNarrowWide,
  Folder as FolderIcon,
  Grid2X2,
  Info,
  List,
  Search,
  Sparkles,
  X,
} from "lucide-react-native";

import { ThemedText } from "@/components/ui/themed-text";
import { AppBackgroundSurface } from "@/components/notes/background-canvas";
import { BottomTabInset } from "@/constants/theme";
import { useTheme } from "@/hooks/use-theme";
import { useFeatureSheet } from "@/lib/settings/feature-discovery-store";

import {
  softDeleteFolder,
  updateFolder,
  useLiveFolders,
} from "@/lib/queries/folders";
import type { FolderWithCount } from "@/lib/types/folders";
import { FolderCard } from "@/components/folders/folder-card";
import { FolderPinModal } from "@/components/folders/folder-pin-modal";
import {
  authenticateDevice,
  isUnlockedInSession,
  markUnlockedInSession,
} from "@/lib/auth/biometric-auth";

export default function FoldersScreen() {
  const colors = useTheme();
  const headerHeight = useHeaderHeight();
  const { presentGuide } = useFeatureSheet();

  // Folders State
  const [folderSearch, setFolderSearch] = useState("");
  const [folderSortBy, setFolderSortBy] = useState<
    "updatedAt" | "name" | "createdAt"
  >("updatedAt");
  const [folderSortDir, setFolderSortDir] = useState<"asc" | "desc">("desc");
  const [folderLayout, setFolderLayout] = useState<"grid" | "list">("grid");

  const [lockedFolderToUnlock, setLockedFolderToUnlock] =
    useState<FolderWithCount | null>(null);

  const { data: folders = [] } = useLiveFolders({
    search: folderSearch.trim() || undefined,
    orderBy: folderSortBy,
    orderDirection: folderSortDir,
  });

  // Folder Handlers
  const [pinModalMode, setPinModalMode] = useState<
    "unlock" | "set-pin" | "verify-disable"
  >("unlock");

  const handleFolderPress = async (folder: FolderWithCount) => {
    if (!folder.isLocked || isUnlockedInSession(folder.id)) {
      router.push(`/folders/${folder.id}` as Href);
      return;
    }
    const outcome = await authenticateDevice(`Unlock "${folder.name}"`);
    if (outcome === "authenticated") {
      markUnlockedInSession(folder.id);
      router.push(`/folders/${folder.id}` as Href);
    } else if (outcome === "unavailable") {
      setPinModalMode("unlock");
      setLockedFolderToUnlock(folder);
    }
  };

  const handlePinModalSuccess = async (
    folder: FolderWithCount,
    enteredPin: string,
  ) => {
    setLockedFolderToUnlock(null);
    if (pinModalMode === "set-pin") {
      try {
        await updateFolder(folder.id, {
          isLocked: true,
          pinCode: enteredPin,
        });
      } catch {
        Alert.alert("Error", "Could not lock folder");
      }
      return;
    }
    if (pinModalMode === "verify-disable") {
      try {
        await updateFolder(folder.id, {
          isLocked: false,
          pinCode: null,
        });
      } catch {
        Alert.alert("Error", "Could not unlock folder");
      }
      return;
    }
    markUnlockedInSession(folder.id);
    router.push(`/folders/${folder.id}` as Href);
  };

  const handleDeleteFolder = (folder: FolderWithCount) => {
    Alert.alert(
      "Delete Folder",
      `Delete "${folder.name}"? Notes inside will remain in your library.`,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete",
          style: "destructive",
          onPress: async () => {
            try {
              await softDeleteFolder(folder.id);
              Haptics.notificationAsync(
                Haptics.NotificationFeedbackType.Success,
              );
            } catch {
              Alert.alert("Error", "Could not delete folder");
            }
          },
        },
      ],
    );
  };

  const handleToggleLockFolder = async (folder: FolderWithCount) => {
    const prompt = folder.isLocked
      ? `Remove lock from "${folder.name}"`
      : `Lock "${folder.name}"`;
    const outcome = await authenticateDevice(prompt);

    if (outcome === "authenticated") {
      try {
        await updateFolder(
          folder.id,
          folder.isLocked
            ? { isLocked: false, pinCode: null }
            : { isLocked: true },
        );
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      } catch {
        Alert.alert("Error", "Could not change lock status");
      }
      return;
    }

    if (outcome === "unavailable") {
      setPinModalMode(folder.isLocked ? "verify-disable" : "set-pin");
      setLockedFolderToUnlock(folder);
    }
  };

  const handleCycleFolderSort = () => {
    Haptics.selectionAsync();
    setFolderSortBy((prev) => {
      if (prev === "updatedAt") return "name";
      if (prev === "name") return "createdAt";
      return "updatedAt";
    });
  };

  const handleToggleSortDirection = () => {
    Haptics.selectionAsync();
    setFolderSortDir((prev) => (prev === "asc" ? "desc" : "asc"));
  };

  const renderFolderItem = useCallback(
    ({ item }: { item: FolderWithCount }) => (
      <View
        className={folderLayout === "grid" ? "w-1/2 p-1" : "w-full py-1"}>
        <FolderCard
          folder={item}
          onPress={handleFolderPress}
          // onEdit={handleEditFolder}
          onEdit={(folder) =>
            router.push({
              pathname: "/notes/create-folder",
              params: {
                folder: JSON.stringify(folder),
              },
            })
          }

          onToggleLock={handleToggleLockFolder}
          onDelete={handleDeleteFolder}
        />
      </View>
    ),
    [folderLayout],
  );

  return (
    <View className="flex-1">
      <Stack.Screen
        options={{
          headerShown: true,
          headerTransparent: true,
          headerStyle: { backgroundColor: "transparent" },
          title: "Folders",
          ...(Platform.OS === "android"
            ? {
                headerRight: () => (
                  <View className="flex-row items-center gap-1">
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="Folder locking info"
                      hitSlop={6}
                      onPress={() => {
                        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                        presentGuide("folder_locking");
                      }}
                      className="p-2 rounded-full active:opacity-60">
                      <Info size={20} color={colors.text} />
                    </Pressable>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="Ask iKeen AI"
                      hitSlop={6}
                      onPress={() => router.push("/agent")}
                      className="p-2 rounded-full active:opacity-60">
                      <Sparkles size={20} color={colors.text} />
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
            icon="info.circle"
            onPress={() => {
              Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
              presentGuide("folder_locking");
            }}
          />
          <Stack.Toolbar.Button
            icon="sparkles"
            onPress={() => router.push("/agent")}
          />
        </Stack.Toolbar>
      )}
      <AppBackgroundSurface />
      <View className="flex-1" style={{ paddingTop: headerHeight }}>

      {/* Folders View Mode */}
      <View className="flex-1 px-4">
        {/* Search Folder Pill Input */}
        <View className="flex-row items-center h-10 px-4 rounded-full bg-background-element border border-border shadow-xs mb-2">
          <Search size={18} color={colors.textSecondary} />
          <TextInput
            value={folderSearch}
            onChangeText={setFolderSearch}
            placeholder="Search Folder"
            placeholderTextColor={colors.textSecondary}
            className="flex-1 ml-2.5 text-sm text-text"
          />
          {folderSearch.length > 0 && (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Clear folder search"
              onPress={() => setFolderSearch("")}
              hitSlop={8}
              className="min-h-11 min-w-11 items-center justify-center">
              <X size={16} color={colors.textSecondary} />
            </Pressable>
          )}
        </View>

        {/* Folders List/Grid */}
        <FlatList
          key={folderLayout} // Re-render when layout columns change
          data={folders}
          numColumns={folderLayout === "grid" ? 2 : 1}
          renderItem={renderFolderItem}
          keyExtractor={(item) => item.id}
          className="flex-1"
          contentContainerStyle={{
            paddingBottom: BottomTabInset + 80,
          }}
          showsVerticalScrollIndicator={false}
          ListHeaderComponent={
            //  {/* Sort & Layout Control Row */}
            <View className="flex-row items-center justify-between pt-1">
              <View className="flex-row items-center gap-1.5">
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={
                    folderSortDir === "desc"
                      ? "Sort descending, tap to reverse"
                      : "Sort ascending, tap to reverse"
                  }
                  onPress={handleToggleSortDirection}
                  hitSlop={8}
                  className="min-h-11 min-w-11 items-center justify-center">
                  {folderSortDir === "desc" ? (
                    <ArrowDownWideNarrow size={17} color={colors.text} />
                  ) : (
                    <ArrowUpNarrowWide size={17} color={colors.text} />
                  )}
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Change sort field"
                  onPress={handleCycleFolderSort}
                  className="flex-row items-center min-h-11 active:opacity-70">
                  <Text className="text-sm font-semibold text-text">
                    {folderSortBy === "updatedAt"
                      ? "Last modified"
                      : folderSortBy === "name"
                        ? "Name"
                        : "Date created"}
                  </Text>
                </Pressable>
              </View>

              <Pressable
                accessibilityRole="button"
                accessibilityLabel={
                  folderLayout === "grid"
                    ? "Switch to list view"
                    : "Switch to grid view"
                }
                onPress={() => {
                  Haptics.selectionAsync();
                  setFolderLayout((prev) =>
                    prev === "grid" ? "list" : "grid",
                  );
                }}
                hitSlop={8}
                className="min-h-11 min-w-11 rounded-lg items-center justify-center active:bg-background-element">
                {folderLayout === "grid" ? (
                  <Grid2X2 size={20} color={colors.text} />
                ) : (
                  <List size={20} color={colors.text} />
                )}
              </Pressable>
            </View>
          }
          ListEmptyComponent={
            <View className="items-center justify-center py-20 px-6">
              <View className="w-16 h-16 rounded-full items-center justify-center bg-background-element mb-3">
                <FolderIcon size={32} color={colors.textSecondary} />
              </View>
              <ThemedText className="font-semibold text-base text-text text-center">
                {folderSearch.trim() ? "No matching folders" : "No folders yet"}
              </ThemedText>
              <Text className="text-xs text-text-secondary text-center mt-1.5 leading-relaxed">
                {folderSearch.trim()
                  ? "Try a different search keyword."
                  : "Tap the + button to create your first folder."}
              </Text>
            </View>
          }
        />
      </View>
      </View>

      {/* Locked Folder PIN Unlock Modal */}
      <FolderPinModal
        visible={lockedFolderToUnlock !== null}
        folder={lockedFolderToUnlock}
        mode={pinModalMode}
        onClose={() => setLockedFolderToUnlock(null)}
        onSuccess={handlePinModalSuccess}
      />
    </View>
  );
}
