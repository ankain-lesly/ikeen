import { memo, useCallback, useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Platform,
  Pressable,
  RefreshControl,
  Text,
  View,
} from "react-native";
import { Image } from "expo-image";
import { createVideoPlayer, type VideoThumbnail } from "expo-video";
import { FlashList } from "@shopify/flash-list";
import { Stack, router, useLocalSearchParams } from "expo-router";
import { useHeaderHeight } from "expo-router/build/react-navigation/elements";
import * as Clipboard from "expo-clipboard";
import * as Haptics from "@/lib/haptics";
import {
  File,
  FileText,
  Film,
  Headphones,
  Image as ImageIcon,
  Play,
  Sparkles,
} from "lucide-react-native";
import {
  classifyMediaKind,
  formatFileSize,
  getAvailableMediaFilters,
  getAvailableMediaFiltersFromSummary,
  groupMediaByDate,
  type LibraryFilter,
  type LibraryScope,
  type MediaDateSection,
  type UserMediaItem,
} from "@repo/types";
import { classifyChatAttachmentKind, formatDate } from "@repo/utils";
import type { MediaItem } from "@/lib/types/notes";
import { useAgentSession } from "@/hooks/use-agent-session";
import { useTheme } from "@/hooks/use-theme";
import { useAuthStore } from "@/lib/auth/auth-store";
import {
  useInfiniteUserMedia,
  useLiveLocalNoteMedia,
  useUserMediaSummary,
} from "@/lib/queries/media";
import { MediaPreviewModal } from "@/components/notes/blocks/media-preview-modal";
import { AppBackgroundSurface } from "@/components/notes/background-canvas";
import { NativeSegmentedRow } from "@/components/ui/segmented-control";
import { markFeatureSeen } from "@/lib/settings/feature-discovery-store";
import { toast } from "@/lib/toast";

// Cache resolved aspect ratios across cell recycling to eliminate height flicker
const aspectRatioCache = new Map<string, number>();

type CachedVideoMeta = {
  thumb: VideoThumbnail | null;
  durationSec: number;
};

const videoThumbCache = new Map<string, CachedVideoMeta>();
const videoThumbInFlight = new Map<string, Promise<CachedVideoMeta>>();

function formatVideoDuration(seconds: number): string {
  const total = Math.max(0, Math.round(seconds));
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  return `${mins}:${secs < 10 ? "0" : ""}${secs}`;
}

function loadVideoThumbnail(
  id: string,
  uri: string,
): Promise<CachedVideoMeta> {
  const cached = videoThumbCache.get(id);
  if (cached) return Promise.resolve(cached);

  const pending = videoThumbInFlight.get(id);
  if (pending) return pending;

  const task = (async (): Promise<CachedVideoMeta> => {
    let player: ReturnType<typeof createVideoPlayer> | null = null;
    try {
      player = createVideoPlayer(uri);
      const thumbs = await player.generateThumbnailsAsync([0.25], {
        maxWidth: 480,
      });
      const meta: CachedVideoMeta = {
        thumb: thumbs[0] ?? null,
        durationSec:
          typeof player.duration === "number" && Number.isFinite(player.duration)
            ? player.duration
            : 0,
      };
      videoThumbCache.set(id, meta);
      return meta;
    } catch {
      const fallback: CachedVideoMeta = { thumb: null, durationSec: 0 };
      videoThumbCache.set(id, fallback);
      return fallback;
    } finally {
      try {
        player?.release();
      } catch {
        // Ignore release errors on disposed native player
      }
      videoThumbInFlight.delete(id);
    }
  })();

  videoThumbInFlight.set(id, task);
  return task;
}

const VideoTilePreview = memo(function VideoTilePreview({
  id,
  uri,
}: {
  id: string;
  uri: string;
}) {
  const [meta, setMeta] = useState<CachedVideoMeta | undefined>(() =>
    videoThumbCache.get(id),
  );

  useEffect(() => {
    if (!uri || videoThumbCache.has(id)) return;
    let active = true;
    void loadVideoThumbnail(id, uri).then((resolved) => {
      if (active) setMeta(resolved);
    });
    return () => {
      active = false;
    };
  }, [id, uri]);

  return (
    <View className="w-full aspect-[4/3] overflow-hidden rounded-lg border border-border/60 bg-zinc-900 items-center justify-center">
      {meta?.thumb && (
        <Image
          source={meta.thumb}
          contentFit="cover"
          style={{ position: "absolute", inset: 0, width: "100%", height: "100%" }}
        />
      )}
      <View className="w-11 h-11 rounded-full bg-black/45 items-center justify-center">
        <Play size={20} color="#ffffff" fill="#ffffff" />
      </View>
      <View className="absolute top-2 right-2 opacity-80">
        <Film size={14} color="#ffffff" />
      </View>
      {meta && meta.durationSec > 0 && (
        <View className="absolute bottom-2 right-2 px-1.5 py-0.5 rounded bg-black/65">
          <Text className="text-[10px] font-mono font-semibold text-white">
            {formatVideoDuration(meta.durationSec)}
          </Text>
        </View>
      )}
    </View>
  );
});

function toPreviewMediaItem(item: UserMediaItem): MediaItem {
  const kind = classifyMediaKind(item.mimeType);
  const mediaType: MediaItem["mediaType"] =
    kind === "image" ? "image" : kind === "audio" ? "audio" : "file";
  return {
    id: item.id,
    mediaType,
    url: item.url,
    localUri: item.localUri,
    name: item.originalFilename || item.filename,
    caption: item.caption,
    metadata: {
      size: item.size,
      mimeType: item.mimeType,
    },
  };
}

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
  const imageUri = item.localUri || item.url;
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
            source={{ uri: imageUri }}
            contentFit="cover"
            cachePolicy="memory-disk"
            style={{ width: "100%", height: "100%" }}
            onLoad={(e) => {
              const w = e.source?.width;
              const h = e.source?.height;
              if (w && h) {
                const ratio = Math.min(1.45, Math.max(0.68, w / h));
                aspectRatioCache.set(item.id, ratio);
                setAspectRatio(ratio);
              }
            }}
          />
        </View>
      ) : kind === "video" ? (
        <VideoTilePreview id={item.id} uri={imageUri} />
      ) : kind === "audio" ? (
        <View className="w-full aspect-[4/3] overflow-hidden rounded-lg border border-border/60 bg-background-element items-center justify-center gap-2.5">
          <View className="w-12 h-12 rounded-full bg-primary/15 items-center justify-center">
            <Headphones size={22} color={primaryColor} />
          </View>
          <View className="flex-row items-center gap-1">
            {[10, 18, 13, 22, 14, 17, 9].map((h, i) => (
              <View
                key={i}
                style={{ height: h, backgroundColor: primaryColor }}
                className="w-1 rounded-full opacity-55"
              />
            ))}
          </View>
        </View>
      ) : (
        <View className="w-full aspect-[4/3] rounded-lg border border-border/60 bg-background-element items-center justify-center gap-2 px-3">
          {kind === "document" ? (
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
                    {item.noteTitle ? `${item.noteTitle} · ` : ""}
                    {item.size > 0 ? `${formatFileSize(item.size)} · ` : ""}
                    {formatDate(item.createdAt)}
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

const SCOPE_TABS: readonly { key: LibraryScope; label: string }[] = [
  { key: "notes", label: "Notes" },
  { key: "generated", label: "Generated" },
  { key: "chat", label: "Chat" },
];

function parseLibraryScope(value?: string): LibraryScope {
  if (value === "generated" || value === "chat") return value;
  return "notes";
}

export default function LibraryScreen() {
  const colors = useTheme();
  const headerHeight = useHeaderHeight();
  const params = useLocalSearchParams<{ scope?: string }>();
  const initialScope: LibraryScope = parseLibraryScope(params.scope);

  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const [scope, setScope] = useState<LibraryScope>(initialScope);
  const [filter, setFilter] = useState<LibraryFilter>("all");
  const [selectedIndex, setSelectedIndex] = useState<number | null>(null);

  useEffect(() => {
    markFeatureSeen("library");
  }, []);

  const [prevParamScope, setPrevParamScope] = useState(params.scope);
  if (params.scope !== prevParamScope) {
    setPrevParamScope(params.scope);
    if (
      params.scope === "generated" ||
      params.scope === "chat" ||
      params.scope === "notes"
    ) {
      setScope(params.scope);
    }
  }

  const isRemoteScope = scope !== "notes";
  const remoteFolder = scope === "chat" ? "chat" : "generated";

  // Notes scope: instant offline-first local SQLite query joined with notes
  const { data: localNoteMedia, isLoading: isLocalLoading } =
    useLiveLocalNoteMedia();

  // Remote scopes (Generated / Chat): live MediaDock API filtered by folder
  const { data: remoteSummary } = useUserMediaSummary({
    folder: remoteFolder,
    enabled: isRemoteScope,
  });

  const {
    data: remoteData,
    isLoading: isRemoteLoading,
    isRefetching,
    isFetchingNextPage,
    hasNextPage,
    fetchNextPage,
    refetch,
    isError: isRemoteError,
  } = useInfiniteUserMedia({
    folder: remoteFolder,
    type: isRemoteScope && filter !== "all" ? filter : undefined,
    enabled: isRemoteScope,
  });

  const remoteItems = useMemo(
    () => remoteData?.pages.flatMap((p) => p.data ?? []) ?? [],
    [remoteData],
  );

  const allItems = scope === "notes" ? localNoteMedia : remoteItems;
  const isLoading = scope === "notes" ? isLocalLoading : isRemoteLoading;
  const isError = isRemoteScope && isRemoteError;

  const availableFilters = useMemo(
    () =>
      isRemoteScope && remoteSummary?.data?.counts
        ? getAvailableMediaFiltersFromSummary(remoteSummary.data.counts)
        : getAvailableMediaFilters(allItems),
    [isRemoteScope, remoteSummary, allItems],
  );

  const activeFilter: LibraryFilter =
    availableFilters.some((tab) => tab.key === filter) ? filter : "all";

  const filteredItems = useMemo(() => {
    if (isRemoteScope || activeFilter === "all") return allItems;
    return allItems.filter(
      (item) => classifyMediaKind(item.mimeType) === activeFilter,
    );
  }, [isRemoteScope, allItems, activeFilter]);

  const previewItems = useMemo(
    () => filteredItems.map(toPreviewMediaItem),
    [filteredItems],
  );

  const itemById = useMemo(() => {
    const map = new Map<string, UserMediaItem>();
    for (const it of filteredItems) map.set(it.id, it);
    return map;
  }, [filteredItems]);

  const dateSections = useMemo(
    () => groupMediaByDate(filteredItems),
    [filteredItems],
  );

  const isMasonryMode =
    activeFilter === "all" ||
    activeFilter === "image" ||
    activeFilter === "video";

  const handleOpenItem = useCallback(
    (item: UserMediaItem) => {
      const idx = filteredItems.findIndex((i) => i.id === item.id);
      if (idx < 0) return;
      Haptics.selectionAsync();
      setSelectedIndex(idx);
    },
    [filteredItems],
  );

  const handleGenerateWithAI = useCallback(() => {
    Haptics.selectionAsync();
    router.push({
      pathname: "/agent",
      params: {
        prompt: "Generate an image of ",
      },
    });
  }, []);

  const handleCopyUrl = useCallback(async (item: MediaItem) => {
    if (!item.url) return;
    await Clipboard.setStringAsync(item.url);
    Haptics.selectionAsync();
    toast.success("Link copied");
  }, []);

  const handleAskAgent = useCallback(
    (item: MediaItem) => {
      const source = itemById.get(item.id);
      const url = source?.url || item.url;
      if (!url) return;

      const mediaType =
        source?.mimeType ||
        (item.mediaType === "image"
          ? "image/jpeg"
          : item.mediaType === "audio"
            ? "audio/mp4"
            : "");

      if (!classifyChatAttachmentKind(mediaType)) {
        toast.error("This file type is not supported in chat yet");
        return;
      }

      setSelectedIndex(null);
      Haptics.selectionAsync();
      useAgentSession.getState().setPendingAttachment({
        url,
        mediaType,
        filename:
          source?.originalFilename ||
          source?.filename ||
          item.name ||
          "attachment",
      });
      router.push("/agent");
    },
    [itemById],
  );

  const handleOpenNote = useCallback(
    (item: MediaItem) => {
      const source = itemById.get(item.id);
      if (!source?.noteId) return;
      setSelectedIndex(null);
      Haptics.selectionAsync();
      router.push({
        pathname: "/notes/[id]",
        params: { id: source.noteId },
      });
    },
    [itemById],
  );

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

  return (
    <View className="flex-1">
      <Stack.Screen
        options={{
          headerShown: true,
          headerTransparent: true,
          headerStyle: { backgroundColor: "transparent" },
          headerTitleAlign: "center",
          headerTitle: () => (
            <View className="flex-row items-center rounded-full bg-background-element/80 border border-border/60 p-0.5">
              {SCOPE_TABS.map((tab) => {
                const active = scope === tab.key;
                return (
                  <Pressable
                    key={tab.key}
                    onPress={() => {
                      if (scope === tab.key) return;
                      Haptics.selectionAsync();
                      setScope(tab.key);
                      setFilter("all");
                      setSelectedIndex(null);
                    }}
                    className={`px-4 py-1.5 rounded-full ${
                      active ? "bg-card shadow-xs" : ""
                    }`}>
                    <Text
                      className={`text-xs font-semibold ${
                        active ? "text-text" : "text-text-secondary"
                      }`}>
                      {tab.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          ),
          ...(Platform.OS === "android"
            ? {
                headerRight: () => (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Generate with AI"
                    hitSlop={6}
                    onPress={handleGenerateWithAI}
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
          <Stack.Toolbar.Button
            icon="sparkles"
            onPress={handleGenerateWithAI}
          />
        </Stack.Toolbar>
      )}
      <AppBackgroundSurface />
      <View className="flex-1" style={{ paddingTop: headerHeight }}>

        {isRemoteScope && !isAuthenticated ? (
          <View className="flex-1 items-center justify-center px-8 gap-2.5">
            {scope === "generated" ? (
              <Sparkles size={30} color={colors.textSecondary} />
            ) : (
              <ImageIcon size={30} color={colors.textSecondary} />
            )}
            <Text className="text-base font-semibold text-text text-center">
              {scope === "generated"
                ? "Sign in to view Generated Assets"
                : "Sign in to view Chat Files"}
            </Text>
            <Text className="text-xs text-text-secondary text-center">
              {scope === "generated"
                ? "Images generated with iKeen Agent appear here once you sign in."
                : "Images, files, and voice notes shared in iKeen Agent appear here once you sign in."}
            </Text>
          </View>
        ) : (
          <>
            {/* Dynamic Native @expo/ui Segmented Filter Control (tap active again to clear) */}
            {availableFilters.length > 0 && (
              <View className="px-3 pb-3">
                <NativeSegmentedRow
                  options={availableFilters.filter((t) => t.key !== "all")}
                  selected={activeFilter === "all" ? null : activeFilter}
                  onSelect={(key) =>
                    setFilter((prev) => (prev === key ? "all" : key))
                  }
                  inactiveContainerColor={colors.background}
                />
              </View>
            )}

            {/* Date-Grouped Content */}
            {isLoading ? (
              <View className="flex-1 items-center justify-center">
                <ActivityIndicator size="large" color={colors.primary} />
              </View>
            ) : isError ? (
              <View className="flex-1 items-center justify-center px-8 gap-3">
                <Text className="text-sm text-text-secondary text-center">
                  {scope === "generated"
                    ? "Could not load generated assets. Check your connection and try again."
                    : "Could not load chat files. Check your connection and try again."}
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
                  isRemoteScope ? (
                    <RefreshControl
                      refreshing={isRefetching}
                      onRefresh={() => void refetch()}
                      tintColor={colors.primary}
                    />
                  ) : undefined
                }
                onEndReached={() => {
                  if (
                    isRemoteScope &&
                    hasNextPage &&
                    !isFetchingNextPage
                  ) {
                    void fetchNextPage();
                  }
                }}
                onEndReachedThreshold={0.4}
                ListEmptyComponent={
                  isFetchingNextPage ? null : (
                    <View className="items-center justify-center px-8 py-24 gap-2">
                      {scope === "generated" ? (
                        <Sparkles size={28} color={colors.textSecondary} />
                      ) : (
                        <ImageIcon size={28} color={colors.textSecondary} />
                      )}
                      <Text className="text-sm font-medium text-text">
                        {scope === "generated"
                          ? "No generated assets yet"
                          : scope === "chat"
                            ? "No chat files yet"
                            : "No note media yet"}
                      </Text>
                      <Text className="text-xs text-text-secondary text-center">
                        {scope === "generated"
                          ? "Tap the sparkle icon above to generate images with iKeen."
                          : scope === "chat"
                            ? "Images, documents, and voice notes shared in iKeen Agent appear here."
                            : "Photos, videos, audio, and files attached to your notes appear here."}
                      </Text>
                    </View>
                  )
                }
                ListFooterComponent={
                  isRemoteScope && isFetchingNextPage ? (
                    <View className="py-4 items-center">
                      <ActivityIndicator size="small" color={colors.primary} />
                    </View>
                  ) : null
                }
              />
            )}
          </>
        )}

        {/* Shared Native Media Preview Modal (reused from Notes) */}
        <MediaPreviewModal
          items={previewItems}
          initialIndex={selectedIndex ?? 0}
          visible={selectedIndex !== null}
          onDismiss={() => setSelectedIndex(null)}
          showCaptionBar={false}
          onOpenNote={scope === "notes" ? handleOpenNote : undefined}
          onCopyUrl={(item) => void handleCopyUrl(item)}
          onAskAgent={handleAskAgent}
        />
      </View>
    </View>
  );
}
