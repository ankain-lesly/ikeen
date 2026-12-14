import { memo, useCallback, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Image,
  Modal,
  Platform,
  Pressable,
  RefreshControl,
  Share,
  Text,
  View,
} from "react-native";
import { FlashList } from "@shopify/flash-list";
import { router } from "expo-router";
import * as Clipboard from "expo-clipboard";
import {
  Host as UniversalHost,
  TextInput as NativeTextInput,
  type TextInputRef,
} from "@expo/ui";
import {
  DropdownMenu,
  DropdownMenuItem,
  Host as ComposeHost,
  RNHostView,
  SegmentedButton,
  SingleChoiceSegmentedButtonRow,
  Text as ComposeText,
} from "@expo/ui/jetpack-compose";
import * as Haptics from "@/lib/haptics";
import {
  ChevronLeft,
  Copy,
  FileText,
  Headphones,
  Image as ImageIcon,
  ImagePlus,
  Info,
  MessageSquare,
  MoreVertical,
  Plus,
  Search,
  Share2,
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

const MasonryTile = memo(function MasonryTile({
  item,
  onPress,
  primaryColor,
  secondaryColor,
}: {
  item: UserMediaItem;
  onPress: (item: UserMediaItem) => void;
  primaryColor: string;
  secondaryColor: string;
}) {
  const kind = classifyMediaKind(item.mimeType);
  const displayName = item.originalFilename || item.filename;
  const [aspectRatio, setAspectRatio] = useState(1);

  return (
    <Pressable
      onPress={() => onPress(item)}
      className="flex-1 p-0.5 active:opacity-85">
      {kind === "image" ? (
        <View
          style={{ aspectRatio }}
          className="w-full overflow-hidden rounded-md bg-background-element">
          <Image
            source={{ uri: item.url }}
            resizeMode="cover"
            className="w-full h-full"
            onLoad={(e) => {
              const w = e.nativeEvent?.source?.width;
              const h = e.nativeEvent?.source?.height;
              if (w && h) {
                const ratio = Math.min(1.45, Math.max(0.68, w / h));
                setAspectRatio(ratio);
              }
            }}
          />
        </View>
      ) : (
        <View className="w-full aspect-[4/3] rounded-md bg-background-element items-center justify-center gap-2 px-3">
          {kind === "audio" ? (
            <Headphones size={22} color={primaryColor} />
          ) : (
            <FileText size={22} color={secondaryColor} />
          )}
          <Text
            numberOfLines={2}
            className="text-xs text-center text-text-secondary font-medium">
            {displayName}
          </Text>
        </View>
      )}
    </Pressable>
  );
});

export default function LibraryScreen() {
  const colors = useTheme();
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const [filter, setFilter] = useState<LibraryFilter>("all");
  const [search, setSearch] = useState("");
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const searchInputRef = useRef<TextInputRef>(null);

  const [selectedItem, setSelectedItem] = useState<UserMediaItem | null>(null);
  const [showViewerChrome, setShowViewerChrome] = useState(true);
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [isDetailsOpen, setIsDetailsOpen] = useState(false);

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

  const isMasonryMode = filter === "all" || filter === "image";

  const handleOpenItem = useCallback((item: UserMediaItem) => {
    Haptics.selectionAsync();
    setShowViewerChrome(true);
    setIsMenuOpen(false);
    setIsDetailsOpen(false);
    setSelectedItem(item);
  }, []);

  const handleCloseViewer = useCallback(() => {
    setIsMenuOpen(false);
    setIsDetailsOpen(false);
    setSelectedItem(null);
  }, []);

  const handleCloseSearch = useCallback(() => {
    setSearch("");
    setIsSearchOpen(false);
  }, []);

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
    setIsMenuOpen(false);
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
      if (isMasonryMode) {
        return (
          <MasonryTile
            item={item}
            onPress={handleOpenItem}
            primaryColor={colors.primary}
            secondaryColor={colors.textSecondary}
          />
        );
      }

      const kind = classifyMediaKind(item.mimeType);
      const displayName = item.originalFilename || item.filename;

      return (
        <Pressable
          onPress={() => handleOpenItem(item)}
          className="flex-row items-center gap-3.5 px-4 py-3.5 border-b border-border/50 active:bg-background-element">
          {kind === "audio" ? (
            <Headphones size={18} color={colors.primary} />
          ) : (
            <FileText size={18} color={colors.textSecondary} />
          )}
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
    [isMasonryMode, handleOpenItem, colors.primary, colors.textSecondary],
  );

  const selectedKind = selectedItem
    ? classifyMediaKind(selectedItem.mimeType)
    : null;

  return (
    <View className="flex-1 bg-background pt-safe">
      {/* Minimal Native Header */}
      <View className="flex-row items-center justify-between px-2 h-14">
        {isSearchOpen ? (
          <View className="flex-1 flex-row items-center gap-1 px-2">
            <Pressable
              onPress={handleCloseSearch}
              hitSlop={8}
              accessibilityLabel="Close search"
              className="w-10 h-10 items-center justify-center rounded-full active:bg-background-element">
              <ChevronLeft size={22} color={colors.text} />
            </Pressable>
            <View className="flex-1 justify-center">
              <UniversalHost
                matchContents={{ vertical: true }}
                style={{ width: "100%" }}>
                <NativeTextInput
                  ref={searchInputRef}
                  defaultValue={search}
                  placeholder="Search library..."
                  placeholderTextColor={colors.textSecondary}
                  autoFocus
                  returnKeyType="search"
                  onChangeText={setSearch}
                  style={{ backgroundColor: "transparent" }}
                  textStyle={{ color: colors.text, fontSize: 15 }}
                />
              </UniversalHost>
            </View>
            {search.length > 0 && (
              <Pressable
                onPress={() => {
                  searchInputRef.current?.clear();
                  setSearch("");
                }}
                hitSlop={8}
                accessibilityLabel="Clear search"
                className="w-10 h-10 items-center justify-center rounded-full active:bg-background-element">
                <X size={18} color={colors.textSecondary} />
              </Pressable>
            )}
          </View>
        ) : (
          <>
            <View className="flex-row items-center gap-1">
              <Pressable
                onPress={() => router.back()}
                hitSlop={8}
                accessibilityLabel="Go back"
                className="w-10 h-10 items-center justify-center rounded-full active:bg-background-element">
                <ChevronLeft size={22} color={colors.text} />
              </Pressable>
              <Text className="text-lg font-semibold text-text">Library</Text>
            </View>

            {isAuthenticated && (
              <View className="flex-row items-center gap-0.5 pr-1">
                <Pressable
                  onPress={() => {
                    Haptics.selectionAsync();
                    setIsSearchOpen(true);
                  }}
                  hitSlop={8}
                  accessibilityLabel="Search library"
                  className="w-10 h-10 items-center justify-center rounded-full active:bg-background-element">
                  <Search size={20} color={colors.text} />
                </Pressable>
                <Pressable
                  disabled={isUploading}
                  onPress={() => {
                    Haptics.selectionAsync();
                    setIsUploadSheetOpen(true);
                  }}
                  hitSlop={8}
                  accessibilityLabel="Upload to library"
                  className="w-10 h-10 items-center justify-center rounded-full active:bg-background-element">
                  {isUploading ? (
                    <ActivityIndicator size="small" color={colors.primary} />
                  ) : (
                    <Plus size={22} color={colors.text} />
                  )}
                </Pressable>
              </View>
            )}
          </>
        )}
      </View>

      {!isAuthenticated ? (
        <View className="flex-1 items-center justify-center px-8 gap-2.5">
          <ImageIcon size={32} color={colors.textSecondary} />
          <Text className="text-base font-semibold text-text text-center">
            Sign in to access Library
          </Text>
          <Text className="text-xs text-text-secondary text-center">
            Your uploaded photos, audio, and files appear here once signed in.
          </Text>
        </View>
      ) : (
        <>
          {/* Native @expo/ui Segmented Filter Control */}
          <View className="px-3 pb-2.5">
            {Platform.OS === "android" ? (
              <ComposeHost
                matchContents={{ vertical: true }}
                style={{ width: "100%" }}>
                <SingleChoiceSegmentedButtonRow>
                  {FILTER_TABS.map((tab) => (
                    <SegmentedButton
                      key={tab.key}
                      selected={filter === tab.key}
                      onClick={() => {
                        Haptics.selectionAsync();
                        setFilter(tab.key);
                      }}
                      colors={{
                        activeContainerColor: colors.backgroundElement,
                        activeContentColor: colors.text,
                        inactiveContainerColor: colors.background,
                        inactiveContentColor: colors.textSecondary,
                        activeBorderColor: colors.border,
                        inactiveBorderColor: colors.border,
                      }}>
                      <SegmentedButton.Label>
                        <ComposeText>{tab.label}</ComposeText>
                      </SegmentedButton.Label>
                    </SegmentedButton>
                  ))}
                </SingleChoiceSegmentedButtonRow>
              </ComposeHost>
            ) : (
              <View className="flex-row rounded-lg bg-background-element p-0.5">
                {FILTER_TABS.map((tab) => {
                  const active = filter === tab.key;
                  return (
                    <Pressable
                      key={tab.key}
                      onPress={() => {
                        Haptics.selectionAsync();
                        setFilter(tab.key);
                      }}
                      className={`flex-1 items-center py-1.5 rounded-md ${
                        active ? "bg-background" : ""
                      }`}>
                      <Text
                        className={`text-xs font-medium ${
                          active ? "text-text" : "text-text-secondary"
                        }`}>
                        {tab.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            )}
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
                className="px-4 py-2 rounded-lg bg-background-element">
                <Text className="text-xs font-semibold text-text">Retry</Text>
              </Pressable>
            </View>
          ) : filteredItems.length === 0 ? (
            <View className="flex-1 items-center justify-center px-8 gap-2">
              <ImageIcon size={28} color={colors.textSecondary} />
              <Text className="text-sm font-medium text-text">
                No assets found
              </Text>
            </View>
          ) : (
            <FlashList
              key={isMasonryMode ? "masonry" : "list"}
              data={filteredItems}
              masonry={isMasonryMode}
              numColumns={isMasonryMode ? 2 : 1}
              renderItem={renderItem}
              keyExtractor={(item) => item.id}
              contentContainerStyle={{
                paddingHorizontal: isMasonryMode ? 2 : 0,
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

      {/* Upload Source Sheet (Native @expo/ui BottomSheet via OptionSheet) */}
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

      {/* Immersive Full-Screen Asset Viewer */}
      <Modal
        visible={Boolean(selectedItem)}
        animationType="fade"
        transparent
        onRequestClose={handleCloseViewer}>
        <View className="flex-1 bg-black pt-safe pb-safe">
          {/* Canvas: Tap to toggle HUD chrome */}
          <Pressable
            onPress={() => setShowViewerChrome((prev) => !prev)}
            className="flex-1 items-center justify-center">
            {selectedItem && selectedKind === "image" ? (
              <Image
                source={{ uri: selectedItem.url }}
                resizeMode="contain"
                className="w-full h-full"
              />
            ) : selectedItem ? (
              <View className="items-center gap-3 px-8">
                {selectedKind === "audio" ? (
                  <Headphones size={40} color="#ffffff" />
                ) : (
                  <FileText size={40} color="#ffffff" />
                )}
                <Text className="text-sm font-medium text-white text-center">
                  {selectedItem.originalFilename || selectedItem.filename}
                </Text>
                <Text className="text-xs text-white/60">
                  {selectedItem.mimeType} · {formatFileSize(selectedItem.size)}
                </Text>
              </View>
            ) : null}
          </Pressable>

          {/* Minimal Top Bar */}
          {showViewerChrome && selectedItem && (
            <View className="absolute top-0 inset-x-0 pt-safe px-2 flex-row items-center justify-between bg-black/50">
              <Pressable
                onPress={handleCloseViewer}
                hitSlop={8}
                accessibilityLabel="Close viewer"
                className="w-11 h-11 items-center justify-center rounded-full">
                <X size={22} color="#ffffff" />
              </Pressable>

              {/* Native @expo/ui DropdownMenu for secondary actions */}
              <ComposeHost matchContents>
                <DropdownMenu
                  expanded={isMenuOpen}
                  onDismissRequest={() => setIsMenuOpen(false)}>
                  <DropdownMenu.Trigger>
                    <RNHostView matchContents>
                      <Pressable
                        onPress={() => {
                          Haptics.selectionAsync();
                          setIsMenuOpen((prev) => !prev);
                        }}
                        hitSlop={8}
                        accessibilityLabel="Asset actions"
                        className="w-11 h-11 items-center justify-center rounded-full">
                        <MoreVertical size={20} color="#ffffff" />
                      </Pressable>
                    </RNHostView>
                  </DropdownMenu.Trigger>
                  <DropdownMenu.Items>
                    {selectedKind === "image" && (
                      <DropdownMenuItem
                        onClick={() => {
                          setIsMenuOpen(false);
                          void handleSetAsBackground(selectedItem);
                        }}>
                        <DropdownMenuItem.LeadingIcon>
                          <RNHostView matchContents>
                            <ImageIcon size={18} color={colors.text} />
                          </RNHostView>
                        </DropdownMenuItem.LeadingIcon>
                        <DropdownMenuItem.Text>
                          <ComposeText color={colors.text}>
                            Set as App Background
                          </ComposeText>
                        </DropdownMenuItem.Text>
                      </DropdownMenuItem>
                    )}

                    <DropdownMenuItem
                      onClick={() => {
                        setIsMenuOpen(false);
                        void handleCopyUrl(selectedItem.url);
                      }}>
                      <DropdownMenuItem.LeadingIcon>
                        <RNHostView matchContents>
                          <Copy size={18} color={colors.text} />
                        </RNHostView>
                      </DropdownMenuItem.LeadingIcon>
                      <DropdownMenuItem.Text>
                        <ComposeText color={colors.text}>Copy Link</ComposeText>
                      </DropdownMenuItem.Text>
                    </DropdownMenuItem>

                    <DropdownMenuItem
                      onClick={() => handleAskAgent(selectedItem)}>
                      <DropdownMenuItem.LeadingIcon>
                        <RNHostView matchContents>
                          <MessageSquare size={18} color={colors.text} />
                        </RNHostView>
                      </DropdownMenuItem.LeadingIcon>
                      <DropdownMenuItem.Text>
                        <ComposeText color={colors.text}>Ask iKeen</ComposeText>
                      </DropdownMenuItem.Text>
                    </DropdownMenuItem>
                  </DropdownMenu.Items>
                </DropdownMenu>
              </ComposeHost>
            </View>
          )}

          {/* Quiet Bottom Bar: Share + Details */}
          {showViewerChrome && selectedItem && (
            <View className="absolute bottom-0 inset-x-0 pb-safe bg-black/50">
              <View className="flex-row items-center justify-around py-3">
                <Pressable
                  onPress={() => void handleShare(selectedItem)}
                  className="items-center gap-1 px-6 py-1 active:opacity-70">
                  <Share2 size={20} color="#ffffff" />
                  <Text className="text-[11px] text-white/80 font-medium">
                    Share
                  </Text>
                </Pressable>

                <Pressable
                  onPress={() => {
                    Haptics.selectionAsync();
                    setIsDetailsOpen(true);
                  }}
                  className="items-center gap-1 px-6 py-1 active:opacity-70">
                  <Info size={20} color="#ffffff" />
                  <Text className="text-[11px] text-white/80 font-medium">
                    Details
                  </Text>
                </Pressable>
              </View>
            </View>
          )}

          {/* Asset Details Sheet (Native @expo/ui BottomSheet) */}
          <OptionSheet
            isPresented={isDetailsOpen}
            onDismiss={() => setIsDetailsOpen(false)}
            title="Details">
            {selectedItem && (
              <View className="gap-3 pb-4">
                <View>
                  <Text className="text-[11px] uppercase tracking-wider text-text-secondary">
                    Filename
                  </Text>
                  <Text className="text-sm text-text mt-0.5">
                    {selectedItem.originalFilename || selectedItem.filename}
                  </Text>
                </View>

                <View className="flex-row gap-6">
                  <View className="flex-1">
                    <Text className="text-[11px] uppercase tracking-wider text-text-secondary">
                      Type
                    </Text>
                    <Text className="text-sm text-text mt-0.5">
                      {selectedItem.mimeType}
                    </Text>
                  </View>
                  <View className="flex-1">
                    <Text className="text-[11px] uppercase tracking-wider text-text-secondary">
                      Size
                    </Text>
                    <Text className="text-sm text-text mt-0.5">
                      {formatFileSize(selectedItem.size)}
                    </Text>
                  </View>
                </View>

                <View>
                  <Text className="text-[11px] uppercase tracking-wider text-text-secondary">
                    Added
                  </Text>
                  <Text className="text-sm text-text mt-0.5">
                    {formatDate(selectedItem.createdAt)}
                  </Text>
                </View>
              </View>
            )}
          </OptionSheet>
        </View>
      </Modal>
    </View>
  );
}
