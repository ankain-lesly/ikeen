import { useCallback, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Image,
  Modal,
  Pressable,
  RefreshControl,
  Share,
  Text,
  TextInput,
  View,
} from "react-native";
import { FlashList } from "@shopify/flash-list";
import { router } from "expo-router";
import * as Clipboard from "expo-clipboard";
import * as Haptics from "@/lib/haptics";
import {
  ChevronLeft,
  Copy,
  FileText,
  Headphones,
  Image as ImageIcon,
  ImagePlus,
  Plus,
  Search,
  Share2,
  Sparkles,
  Upload,
  X,
} from "lucide-react-native";
import {
  classifyMediaKind,
  formatFileSize,
  type LibraryFilter,
  type UserMediaItem,
} from "@repo/types";
import { formatDate } from "@repo/utils";
import { useTheme } from "@/hooks/use-theme";
import { useAuthStore } from "@/lib/auth/auth-store";
import {
  useInfiniteUserMedia,
  useUploadLibraryAsset,
} from "@/lib/queries/media";
import { updateUserSettings } from "@/lib/queries/user-settings";
import { pickDocumentFile, pickImagesFromLibrary } from "@/lib/media/pickers";
import { OptionSheet } from "@/components/ui/option-sheet";
import { toast } from "@/lib/toast";

const FILTER_TABS: { key: LibraryFilter; label: string }[] = [
  { key: "all", label: "All" },
  { key: "image", label: "Images" },
  { key: "audio", label: "Audio" },
  { key: "file", label: "Files" },
];

export default function LibraryScreen() {
  const colors = useTheme();
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const [filter, setFilter] = useState<LibraryFilter>("all");
  const [search, setSearch] = useState("");
  const [selectedItem, setSelectedItem] = useState<UserMediaItem | null>(null);
  const [isUploadSheetOpen, setIsUploadSheetOpen] = useState(false);
  const [isUploading, setIsUploading] = useState(false);

  const {
    data,
    isLoading,
    isRefetching,
    isFetchingNextPage,
    hasNextPage,
    fetchNextPage,
    refetch,
    isError,
  } = useInfiniteUserMedia();

  const uploadAsset = useUploadLibraryAsset();

  const allItems = useMemo(
    () => data?.pages.flatMap((p) => p.data ?? []) ?? [],
    [data],
  );

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return allItems.filter((item) => {
      const kind = classifyMediaKind(item.mimeType);
      if (filter !== "all" && kind !== filter) return false;
      if (!q) return true;
      const name = (item.originalFilename || item.filename || "").toLowerCase();
      return name.includes(q);
    });
  }, [allItems, filter, search]);

  const isGridMode = filter === "all" || filter === "image";

  const handleUploadPhoto = useCallback(async () => {
    setIsUploadSheetOpen(false);
    try {
      setIsUploading(true);
      const picked = await pickImagesFromLibrary({ allowsMultiple: false });
      const first = picked[0];
      if (!first?.localUri) return;
      await uploadAsset(first.localUri);
      toast.success("Uploaded to Library");
    } catch {
      toast.error("Failed to upload image");
    } finally {
      setIsUploading(false);
    }
  }, [uploadAsset]);

  const handleUploadFile = useCallback(async () => {
    setIsUploadSheetOpen(false);
    try {
      setIsUploading(true);
      const picked = await pickDocumentFile();
      const first = picked[0];
      if (!first?.localUri) return;
      await uploadAsset(first.localUri);
      toast.success("Uploaded to Library");
    } catch {
      toast.error("Failed to upload file");
    } finally {
      setIsUploading(false);
    }
  }, [uploadAsset]);

  const handleCopyUrl = useCallback(async (url: string) => {
    await Clipboard.setStringAsync(url);
    Haptics.selectionAsync();
    toast.success("Link copied");
  }, []);

  const handleShare = useCallback(async (item: UserMediaItem) => {
    try {
      await Share.share({
        message: item.url,
        url: item.url,
        title: item.originalFilename || item.filename,
      });
    } catch {
      // User dismissed share sheet
    }
  }, []);

  const handleSetAsBackground = useCallback(async (item: UserMediaItem) => {
    try {
      await updateUserSettings({
        background: { type: "image", value: item.url, opacity: 0.55 },
      });
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      toast.success("App background updated");
    } catch {
      toast.error("Failed to set background");
    }
  }, []);

  const handleAskAgent = useCallback((item: UserMediaItem) => {
    setSelectedItem(null);
    Haptics.selectionAsync();
    router.push({
      pathname: "/agent",
      params: {
        prompt: `Let's discuss this asset from my Library (${item.originalFilename || item.filename}): ${item.url}`,
      },
    });
  }, []);

  const renderItem = useCallback(
    ({ item }: { item: UserMediaItem }) => {
      const kind = classifyMediaKind(item.mimeType);
      const displayName = item.originalFilename || item.filename;

      if (isGridMode) {
        return (
          <Pressable
            onPress={() => {
              Haptics.selectionAsync();
              setSelectedItem(item);
            }}
            className="flex-1 p-1">
            <View className="aspect-square rounded-xl overflow-hidden border border-border bg-background-element items-center justify-center">
              {kind === "image" ? (
                <Image
                  source={{ uri: item.url }}
                  resizeMode="cover"
                  className="w-full h-full"
                />
              ) : (
                <View className="items-center justify-center gap-1.5 px-2">
                  {kind === "audio" ? (
                    <Headphones size={22} color={colors.primary} />
                  ) : (
                    <FileText size={22} color={colors.textSecondary} />
                  )}
                  <Text
                    numberOfLines={2}
                    className="text-[10px] text-center text-text-secondary font-medium">
                    {displayName}
                  </Text>
                </View>
              )}
            </View>
          </Pressable>
        );
      }

      return (
        <Pressable
          onPress={() => {
            Haptics.selectionAsync();
            setSelectedItem(item);
          }}
          className="flex-row items-center gap-3 px-4 py-3 border-b border-border/60 active:bg-background-element">
          <View className="w-10 h-10 rounded-xl bg-background-element border border-border items-center justify-center">
            {kind === "audio" ? (
              <Headphones size={18} color={colors.primary} />
            ) : (
              <FileText size={18} color={colors.textSecondary} />
            )}
          </View>
          <View className="flex-1 min-w-0">
            <Text
              numberOfLines={1}
              className="text-sm font-medium text-text">
              {displayName}
            </Text>
            <Text className="text-xs text-text-secondary mt-0.5">
              {formatFileSize(item.size)} · {formatDate(item.createdAt)}
            </Text>
          </View>
        </Pressable>
      );
    },
    [isGridMode, colors.primary, colors.textSecondary],
  );

  const selectedKind = selectedItem
    ? classifyMediaKind(selectedItem.mimeType)
    : null;

  return (
    <View className="flex-1 bg-background pt-safe">
      {/* Header */}
      <View className="flex-row items-center justify-between px-3 py-2.5 border-b border-border/60">
        <View className="flex-row items-center gap-2">
          <Pressable
            onPress={() => router.back()}
            hitSlop={8}
            className="p-2 rounded-full active:bg-background-element">
            <ChevronLeft size={22} color={colors.text} />
          </Pressable>
          <Text className="text-lg font-bold text-text">Library</Text>
        </View>

        {isAuthenticated && (
          <Pressable
            disabled={isUploading}
            onPress={() => {
              Haptics.selectionAsync();
              setIsUploadSheetOpen(true);
            }}
            className="flex-row items-center gap-1.5 px-3 py-1.5 rounded-full bg-background-element border border-border active:opacity-80">
            {isUploading ? (
              <ActivityIndicator size="small" color={colors.primary} />
            ) : (
              <Plus size={15} color={colors.text} />
            )}
            <Text className="text-xs font-semibold text-text">
              {isUploading ? "Uploading..." : "Upload"}
            </Text>
          </Pressable>
        )}
      </View>

      {!isAuthenticated ? (
        <View className="flex-1 items-center justify-center px-8 gap-3">
          <ImageIcon size={36} color={colors.textSecondary} />
          <Text className="text-base font-semibold text-text text-center">
            Sign in to access your Library
          </Text>
          <Text className="text-xs text-text-secondary text-center">
            Your uploaded photos, voice recordings, files, and AI-generated
            images appear here once signed in.
          </Text>
        </View>
      ) : (
        <>
          {/* Search + Filter Tabs */}
          <View className="px-4 pt-3 pb-2 gap-2.5">
            <View className="flex-row items-center gap-2 px-3 h-10 rounded-xl bg-background-element border border-border">
              <Search size={15} color={colors.textSecondary} />
              <TextInput
                value={search}
                onChangeText={setSearch}
                placeholder="Search library..."
                placeholderTextColor={colors.textSecondary}
                className="flex-1 text-sm text-text py-0"
                returnKeyType="search"
              />
              {search.length > 0 && (
                <Pressable onPress={() => setSearch("")} hitSlop={8}>
                  <X size={15} color={colors.textSecondary} />
                </Pressable>
              )}
            </View>

            <View className="flex-row gap-2">
              {FILTER_TABS.map((tab) => {
                const active = filter === tab.key;
                return (
                  <Pressable
                    key={tab.key}
                    onPress={() => {
                      Haptics.selectionAsync();
                      setFilter(tab.key);
                    }}
                    className={`px-3 py-1.5 rounded-full border ${
                      active
                        ? "border-primary bg-primary/10"
                        : "border-border bg-background-element"
                    }`}>
                    <Text
                      className={`text-xs font-semibold ${
                        active ? "text-primary" : "text-text-secondary"
                      }`}>
                      {tab.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>

          {/* Content */}
          {isLoading ? (
            <View className="flex-1 items-center justify-center">
              <ActivityIndicator size="large" color={colors.primary} />
            </View>
          ) : isError ? (
            <View className="flex-1 items-center justify-center px-8 gap-3">
              <Text className="text-sm text-text-secondary text-center">
                Could not load your Library. Check your connection and try again.
              </Text>
              <Pressable
                onPress={() => void refetch()}
                className="px-4 py-2 rounded-xl bg-background-element border border-border">
                <Text className="text-xs font-semibold text-text">Retry</Text>
              </Pressable>
            </View>
          ) : filteredItems.length === 0 ? (
            <View className="flex-1 items-center justify-center px-8 gap-2">
              <ImageIcon size={32} color={colors.textSecondary} />
              <Text className="text-sm font-medium text-text">
                No assets found
              </Text>
              <Text className="text-xs text-text-secondary text-center">
                Upload photos, audio, or files to see them in your Library.
              </Text>
            </View>
          ) : (
            <FlashList
              key={isGridMode ? "grid" : "list"}
              data={filteredItems}
              numColumns={isGridMode ? 3 : 1}
              renderItem={renderItem}
              keyExtractor={(item) => item.id}
              contentContainerStyle={{
                paddingHorizontal: isGridMode ? 8 : 0,
                paddingBottom: 48,
              }}
              refreshControl={
                <RefreshControl
                  refreshing={isRefetching}
                  onRefresh={() => void refetch()}
                  tintColor={colors.primary}
                />
              }
              onEndReached={() => {
                if (hasNextPage && !isFetchingNextPage) {
                  void fetchNextPage();
                }
              }}
              onEndReachedThreshold={0.4}
              ListFooterComponent={
                isFetchingNextPage ? (
                  <View className="py-4 items-center">
                    <ActivityIndicator size="small" color={colors.primary} />
                  </View>
                ) : null
              }
            />
          )}
        </>
      )}

      {/* Upload Source Sheet */}
      <OptionSheet
        isPresented={isUploadSheetOpen}
        onDismiss={() => setIsUploadSheetOpen(false)}
        title="Upload to Library"
        actions={[
          {
            label: "Photo Library",
            icon: <ImagePlus size={20} color={colors.textSecondary} />,
            onPress: () => void handleUploadPhoto(),
            color: colors.text,
          },
          {
            label: "Document / Audio File",
            icon: <Upload size={20} color={colors.textSecondary} />,
            onPress: () => void handleUploadFile(),
            color: colors.text,
          },
        ]}
      />

      {/* Full-Screen Asset Lightbox Modal */}
      <Modal
        visible={Boolean(selectedItem)}
        animationType="fade"
        transparent
        onRequestClose={() => setSelectedItem(null)}>
        <View className="flex-1 bg-black/95 pt-safe pb-safe">
          <View className="flex-row items-center justify-between px-4 py-3">
            <View className="flex-1 mr-3">
              <Text
                numberOfLines={1}
                className="text-sm font-semibold text-white">
                {selectedItem?.originalFilename || selectedItem?.filename}
              </Text>
              {selectedItem && (
                <Text className="text-xs text-white/60 mt-0.5">
                  {formatFileSize(selectedItem.size)} ·{" "}
                  {formatDate(selectedItem.createdAt)}
                </Text>
              )}
            </View>
            <Pressable
              onPress={() => setSelectedItem(null)}
              hitSlop={8}
              className="w-9 h-9 rounded-full bg-white/10 items-center justify-center">
              <X size={18} color="#ffffff" />
            </Pressable>
          </View>

          <View className="flex-1 items-center justify-center px-4">
            {selectedItem && selectedKind === "image" ? (
              <Image
                source={{ uri: selectedItem.url }}
                resizeMode="contain"
                className="w-full h-full"
              />
            ) : selectedItem ? (
              <View className="items-center gap-3 p-6 rounded-2xl bg-white/10">
                {selectedKind === "audio" ? (
                  <Headphones size={40} color="#ffffff" />
                ) : (
                  <FileText size={40} color="#ffffff" />
                )}
                <Text className="text-sm font-medium text-white text-center">
                  {selectedItem.originalFilename || selectedItem.filename}
                </Text>
                <Text className="text-xs text-white/60">
                  {selectedItem.mimeType}
                </Text>
              </View>
            ) : null}
          </View>

          {selectedItem && (
            <View className="flex-row flex-wrap items-center justify-center gap-2 px-4 py-4">
              <Pressable
                onPress={() => void handleCopyUrl(selectedItem.url)}
                className="flex-row items-center gap-1.5 px-3.5 py-2 rounded-full bg-white/15">
                <Copy size={14} color="#ffffff" />
                <Text className="text-xs font-semibold text-white">Copy URL</Text>
              </Pressable>

              <Pressable
                onPress={() => void handleShare(selectedItem)}
                className="flex-row items-center gap-1.5 px-3.5 py-2 rounded-full bg-white/15">
                <Share2 size={14} color="#ffffff" />
                <Text className="text-xs font-semibold text-white">Share</Text>
              </Pressable>

              {selectedKind === "image" && (
                <Pressable
                  onPress={() => void handleSetAsBackground(selectedItem)}
                  className="flex-row items-center gap-1.5 px-3.5 py-2 rounded-full bg-white/15">
                  <ImageIcon size={14} color="#ffffff" />
                  <Text className="text-xs font-semibold text-white">
                    Set Background
                  </Text>
                </Pressable>
              )}

              <Pressable
                onPress={() => handleAskAgent(selectedItem)}
                className="flex-row items-center gap-1.5 px-3.5 py-2 rounded-full bg-primary">
                <Sparkles size={14} color="#000000" />
                <Text className="text-xs font-semibold text-black">
                  Ask iKeen
                </Text>
              </Pressable>
            </View>
          )}
        </View>
      </Modal>
    </View>
  );
}
