import { memo, useCallback, useMemo, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  Image,
  Modal,
  Platform,
  Pressable,
  RefreshControl,
  Share,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import { FlashList } from "@shopify/flash-list";
import { router } from "expo-router";
import * as Clipboard from "expo-clipboard";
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
  ArrowLeft,
  ChevronLeft,
  Copy,
  File,
  FileText,
  Film,
  Headphones,
  Image as ImageIcon,
  ImagePlus,
  Info,
  MessageSquare,
  MoreVertical,
  Plus,
  Share2,
  Upload,
} from "lucide-react-native";
import {
  classifyMediaKind,
  formatFileSize,
  getAvailableMediaFilters,
  groupMediaByDate,
  type LibraryFilter,
  type MediaDateSection,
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

// Cache resolved aspect ratios across cell recycling to eliminate height flicker
const aspectRatioCache = new Map<string, number>();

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
  const [aspectRatio, setAspectRatio] = useState(
    () => aspectRatioCache.get(item.id) ?? 1,
  );

  return (
    <Pressable
      onPress={() => onPress(item)}
      className="w-full active:opacity-85">
      {kind === "image" ? (
        <View
          style={{ aspectRatio }}
          className="w-full overflow-hidden rounded-lg border border-border/60 bg-background-element">
          <Image
            source={{ uri: item.url }}
            resizeMode="cover"
            className="w-full h-full"
            onLoad={(e) => {
              const w = e.nativeEvent?.source?.width;
              const h = e.nativeEvent?.source?.height;
              if (w && h) {
                const ratio = Math.min(1.45, Math.max(0.68, w / h));
                aspectRatioCache.set(item.id, ratio);
                setAspectRatio(ratio);
              }
            }}
          />
        </View>
      ) : (
        <View className="w-full aspect-[4/3] rounded-lg border border-border/60 bg-background-element items-center justify-center gap-2 px-3">
          {kind === "video" ? (
            <Film size={22} color={primaryColor} />
          ) : kind === "audio" ? (
            <Headphones size={22} color={primaryColor} />
          ) : kind === "document" ? (
            <FileText size={22} color={secondaryColor} />
          ) : (
            <File size={22} color={secondaryColor} />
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

const DateSectionBlock = memo(function DateSectionBlock({
  section,
  isMasonryMode,
  onOpenItem,
  primaryColor,
  secondaryColor,
}: {
  section: MediaDateSection;
  isMasonryMode: boolean;
  onOpenItem: (item: UserMediaItem) => void;
  primaryColor: string;
  secondaryColor: string;
}) {
  const { leftCol, rightCol } = useMemo(() => {
    const left: UserMediaItem[] = [];
    const right: UserMediaItem[] = [];
    section.items.forEach((item, index) => {
      if (index % 2 === 0) left.push(item);
      else right.push(item);
    });
    return { leftCol: left, rightCol: right };
  }, [section.items]);

  return (
    <View className="mb-5">
      <Text className="px-3.5 pb-2 text-xs font-medium text-text-secondary">
        {section.label}
      </Text>

      {isMasonryMode ? (
        <View className="flex-row gap-1.5 px-2.5">
          <View className="flex-1 gap-1.5">
            {leftCol.map((item) => (
              <MasonryTile
                key={item.id}
                item={item}
                onPress={onOpenItem}
                primaryColor={primaryColor}
                secondaryColor={secondaryColor}
              />
            ))}
          </View>
          <View className="flex-1 gap-1.5">
            {rightCol.map((item) => (
              <MasonryTile
                key={item.id}
                item={item}
                onPress={onOpenItem}
                primaryColor={primaryColor}
                secondaryColor={secondaryColor}
              />
            ))}
          </View>
        </View>
      ) : (
        <View className="mx-3 overflow-hidden rounded-xl border border-border/60 bg-background-element/40">
          {section.items.map((item, idx) => {
            const kind = classifyMediaKind(item.mimeType);
            const displayName = item.originalFilename || item.filename;
            return (
              <Pressable
                key={item.id}
                onPress={() => onOpenItem(item)}
                className={`flex-row items-center gap-3.5 px-3.5 py-3 active:bg-background-element ${
                  idx > 0 ? "border-t border-border/50" : ""
                }`}>
                {kind === "video" ? (
                  <Film size={18} color={primaryColor} />
                ) : kind === "audio" ? (
                  <Headphones size={18} color={primaryColor} />
                ) : kind === "document" ? (
                  <FileText size={18} color={secondaryColor} />
                ) : (
                  <File size={18} color={secondaryColor} />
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
          })}
        </View>
      )}
    </View>
  );
});

export default function LibraryScreen() {
  const colors = useTheme();
  const { width: screenWidth } = useWindowDimensions();
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const [filter, setFilter] = useState<LibraryFilter>("all");

  const [selectedIndex, setSelectedIndex] = useState<number | null>(null);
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

  const availableFilters = useMemo(
    () => getAvailableMediaFilters(allItems),
    [allItems],
  );

  const activeFilter: LibraryFilter =
    availableFilters.some((tab) => tab.key === filter) ? filter : "all";

  const filteredItems = useMemo(() => {
    if (activeFilter === "all") return allItems;
    return allItems.filter(
      (item) => classifyMediaKind(item.mimeType) === activeFilter,
    );
  }, [allItems, activeFilter]);

  const dateSections = useMemo(
    () => groupMediaByDate(filteredItems),
    [filteredItems],
  );

  const selectedItem =
    selectedIndex !== null && selectedIndex >= 0 && selectedIndex < filteredItems.length
      ? filteredItems[selectedIndex]
      : null;
  const selectedKind = selectedItem
    ? classifyMediaKind(selectedItem.mimeType)
    : null;

  const isMasonryMode =
    activeFilter === "all" ||
    activeFilter === "image" ||
    activeFilter === "video";

  const handleOpenItem = useCallback(
    (item: UserMediaItem) => {
      const idx = filteredItems.findIndex((i) => i.id === item.id);
      if (idx < 0) return;
      Haptics.selectionAsync();
      setShowViewerChrome(true);
      setIsMenuOpen(false);
      setIsDetailsOpen(false);
      setSelectedIndex(idx);
    },
    [filteredItems],
  );

  const handleCloseViewer = useCallback(() => {
    if (isDetailsOpen) {
      setIsDetailsOpen(false);
      return;
    }
    setIsMenuOpen(false);
    setSelectedIndex(null);
  }, [isDetailsOpen]);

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
    setSelectedIndex(null);
    Haptics.selectionAsync();
    router.push({
      pathname: "/agent",
      params: {
        prompt: `Let's discuss this asset from my Library (${item.originalFilename || item.filename}): ${item.url}`,
      },
    });
  }, []);

  const renderSection = useCallback(
    ({ item }: { item: MediaDateSection }) => (
      <DateSectionBlock
        section={item}
        isMasonryMode={isMasonryMode}
        onOpenItem={handleOpenItem}
        primaryColor={colors.primary}
        secondaryColor={colors.textSecondary}
      />
    ),
    [isMasonryMode, handleOpenItem, colors.primary, colors.textSecondary],
  );

  const renderViewerPage = useCallback(
    ({ item }: { item: UserMediaItem }) => {
      const kind = classifyMediaKind(item.mimeType);
      return (
        <Pressable
          onPress={() => setShowViewerChrome((prev) => !prev)}
          style={{ width: screenWidth }}
          className="flex-1 items-center justify-center">
          {kind === "image" ? (
            <Image
              source={{ uri: item.url }}
              resizeMode="contain"
              className="w-full h-full"
            />
          ) : (
            <View className="items-center gap-3 px-8">
              {kind === "video" ? (
                <Film size={40} color="#ffffff" />
              ) : kind === "audio" ? (
                <Headphones size={40} color="#ffffff" />
              ) : kind === "document" ? (
                <FileText size={40} color="#ffffff" />
              ) : (
                <File size={40} color="#ffffff" />
              )}
              <Text className="text-sm font-medium text-white text-center">
                {item.originalFilename || item.filename}
              </Text>
              <Text className="text-xs text-white/60">
                {item.mimeType} · {formatFileSize(item.size)}
              </Text>
            </View>
          )}
        </Pressable>
      );
    },
    [screenWidth],
  );

  return (
    <View className="flex-1 bg-background pt-safe">
      {/* Minimal Native Header */}
      <View className="flex-row items-center justify-between px-2 h-14">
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
          <Pressable
            disabled={isUploading}
            onPress={() => {
              Haptics.selectionAsync();
              setIsUploadSheetOpen(true);
            }}
            hitSlop={8}
            accessibilityLabel="Upload to library"
            className="w-10 h-10 items-center justify-center rounded-full active:bg-background-element mr-1">
            {isUploading ? (
              <ActivityIndicator size="small" color={colors.primary} />
            ) : (
              <Plus size={22} color={colors.text} />
            )}
          </Pressable>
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
          {/* Dynamic Native @expo/ui Segmented Filter Control */}
          {availableFilters.length > 0 && (
            <View className="px-3 pb-3">
              {Platform.OS === "android" ? (
                <ComposeHost
                  matchContents={{ vertical: true }}
                  style={{ width: "100%" }}>
                  <SingleChoiceSegmentedButtonRow>
                    {availableFilters.map((tab) => (
                      <SegmentedButton
                        key={tab.key}
                        selected={activeFilter === tab.key}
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
                  {availableFilters.map((tab) => {
                    const active = activeFilter === tab.key;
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
          )}

          {/* Date-Grouped Content with Infinite Scroll */}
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
          ) : (
            <FlashList
              data={dateSections}
              renderItem={renderSection}
              keyExtractor={(section) => section.key}
              contentContainerStyle={{ paddingTop: 4, paddingBottom: 48 }}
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
              ListEmptyComponent={
                isFetchingNextPage ? null : (
                  <View className="items-center justify-center px-8 py-24 gap-2">
                    <ImageIcon size={28} color={colors.textSecondary} />
                    <Text className="text-sm font-medium text-text">
                      No assets found
                    </Text>
                  </View>
                )
              }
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

      {/* Native Full-Screen Swipeable Asset Viewer (Screenshot Concept) */}
      <Modal
        visible={selectedItem !== null}
        animationType="fade"
        transparent
        statusBarTranslucent
        onRequestClose={handleCloseViewer}>
        <View className="flex-1 bg-black">
          {selectedIndex !== null && (
            <FlatList
              data={filteredItems}
              horizontal
              pagingEnabled
              showsHorizontalScrollIndicator={false}
              initialScrollIndex={selectedIndex}
              getItemLayout={(_, index) => ({
                length: screenWidth,
                offset: screenWidth * index,
                index,
              })}
              keyExtractor={(item) => item.id}
              renderItem={renderViewerPage}
              onMomentumScrollEnd={(e) => {
                const nextIndex = Math.round(
                  e.nativeEvent.contentOffset.x / screenWidth,
                );
                if (nextIndex >= 0 && nextIndex < filteredItems.length) {
                  setSelectedIndex(nextIndex);
                  setIsMenuOpen(false);
                }
              }}
            />
          )}

          {/* Screenshot-Clean Top Header: Back | Share, Info, More (⋮) */}
          {showViewerChrome && selectedItem && (
            <View className="absolute top-0 inset-x-0 pt-safe px-2 h-24 flex-row items-center justify-between bg-black/45">
              <Pressable
                onPress={handleCloseViewer}
                hitSlop={8}
                accessibilityLabel="Close viewer"
                className="w-11 h-11 items-center justify-center rounded-full">
                <ArrowLeft size={22} color="#ffffff" />
              </Pressable>

              <View className="flex-row items-center gap-0.5">
                <Pressable
                  onPress={() => void handleShare(selectedItem)}
                  hitSlop={8}
                  accessibilityLabel="Share"
                  className="w-11 h-11 items-center justify-center rounded-full">
                  <Share2 size={20} color="#ffffff" />
                </Pressable>

                <Pressable
                  onPress={() => {
                    Haptics.selectionAsync();
                    setIsDetailsOpen(true);
                  }}
                  hitSlop={8}
                  accessibilityLabel="File details"
                  className="w-11 h-11 items-center justify-center rounded-full">
                  <Info size={20} color="#ffffff" />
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
                          accessibilityLabel="More actions"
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
            </View>
          )}

          {/* Pure Metadata File Details Sheet (Native @expo/ui BottomSheet) */}
          <OptionSheet
            isPresented={isDetailsOpen}
            onDismiss={() => setIsDetailsOpen(false)}
            title="File Details">
            {selectedItem && (
              <View className="gap-3.5 pb-4">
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

                <View>
                  <Text className="text-[11px] uppercase tracking-wider text-text-secondary">
                    URL
                  </Text>
                  <View className="flex-row items-center gap-2 mt-0.5">
                    <Text
                      numberOfLines={1}
                      className="flex-1 text-xs text-text-secondary">
                      {selectedItem.url}
                    </Text>
                    <Pressable
                      onPress={() => void handleCopyUrl(selectedItem.url)}
                      hitSlop={8}
                      accessibilityLabel="Copy URL"
                      className="p-1.5 rounded-md active:bg-background-element">
                      <Copy size={15} color={colors.textSecondary} />
                    </Pressable>
                  </View>
                </View>
              </View>
            )}
          </OptionSheet>
        </View>
      </Modal>
    </View>
  );
}
