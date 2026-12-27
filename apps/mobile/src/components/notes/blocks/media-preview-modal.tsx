import React, { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Dimensions,
  FlatList,
  Modal,
  Pressable,
  Text,
  View,
} from "react-native";
import {
  Gesture,
  GestureDetector,
  GestureHandlerRootView,
} from "react-native-gesture-handler";
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";
import { Image } from "expo-image";
import { useVideoPlayer, VideoView } from "expo-video";
import {
  ArrowLeft,
  Check,
  Edit3,
  ExternalLink,
  FileText,
  Image as ImageIcon,
  Info,
  MessageSquare,
  Pause,
  Play,
  RotateCcw,
  Share2,
  Smartphone,
} from "lucide-react-native";
import { useTheme } from "@/hooks/use-theme";
import * as Haptics from "@/lib/haptics";
import type { AudioMetadata, FileMetadata, MediaItem } from "@/lib/types/notes";
import { formatFileSize } from "@/lib/media/file-system";
import {
  formatDuration,
  useAudioPlayerState,
} from "@/lib/media/use-audio-player";
import { AudioWaveform } from "./audio-waveform";
import { MediaOptionsDropdown } from "./media-options-dropdown";
import { MediaFileInfoSheet } from "./media-file-info-sheet";
import { OptionSheet } from "@/components/ui/option-sheet";
import { FeatureSheetHost } from "@/components/ui/feature-sheet-host";
import {
  getUserSettingsRowId,
  updateUserSettings,
} from "@/lib/queries/user-settings";
import {
  enqueueMediaUpload,
  processMediaUploadQueue,
} from "@/lib/media/upload-service";
import { KeyboardGradualWrapper } from "@/components/keyboard-gradual-animation";
import { AnimatedEntryView } from "@/components/ui/animated";
import { StatusBar } from "expo-status-bar";
import { MarkdownBody, MarkdownEditor } from "@/components/markdown";
import { capitalize } from "@repo/utils";
import { toast } from "@/lib/toast";
import { openMediaFileExternally } from "@/lib/media/open-file";
import * as Sharing from "expo-sharing";

const { width: SCREEN_WIDTH, height: SCREEN_HEIGHT } = Dimensions.get("window");

const VIDEO_EXT_RE = /\.(mp4|mov|m4v|webm|mkv|avi|3gp)(?:[?#]|$)/i;

function isVideoMediaItem(item: MediaItem): boolean {
  const mime =
    item.metadata &&
    "mimeType" in item.metadata &&
    typeof item.metadata.mimeType === "string"
      ? item.metadata.mimeType.toLowerCase()
      : "";
  if (mime.startsWith("video/")) return true;
  const candidate = item.name || item.url || item.localUri || "";
  return VIDEO_EXT_RE.test(candidate);
}

const VideoPreviewPlayer = React.memo(function VideoPreviewPlayer({
  uri,
  isActive,
}: {
  uri: string;
  isActive: boolean;
}) {
  const player = useVideoPlayer(uri, (p) => {
    p.loop = false;
  });

  useEffect(() => {
    if (!isActive) {
      try {
        player.pause();
      } catch {
        // Player already released
      }
    }
  }, [isActive, player]);

  return (
    <View style={{ width: SCREEN_WIDTH, height: SCREEN_HEIGHT }}>
      <VideoView
        player={player}
        style={{ width: "100%", height: "100%" }}
        nativeControls
        contentFit="contain"
      />
    </View>
  );
});

export interface MediaPreviewModalProps {
  items: MediaItem[];
  initialIndex: number;
  visible: boolean;
  onDismiss: () => void;
  onUpdateCaption?: (id: string, caption: string) => void;
  onRemoveMedia?: (id: string) => void;
  onSetNoteBackground?: (item: MediaItem) => void;
  onOpenNote?: (item: MediaItem) => void;
  onCopyUrl?: (item: MediaItem) => void;
  onAskAgent?: (item: MediaItem) => void;
  showCaptionBar?: boolean;
  onCommit?: () => void;
}

export const MediaPreviewModal = React.memo(function MediaPreviewModal(
  props: MediaPreviewModalProps,
) {
  if (!props.visible || props.items.length === 0) {
    return null;
  }

  return (
    <MediaPreviewModalContent
      key={`preview-${props.initialIndex ?? 0}`}
      {...props}
    />
  );
});

function MediaPreviewModalContent({
  items,
  initialIndex = 0,
  visible,
  onDismiss,
  onUpdateCaption,
  onRemoveMedia,
  onSetNoteBackground,
  onOpenNote,
  onCopyUrl,
  onAskAgent,
  showCaptionBar = true,
  onCommit,
}: MediaPreviewModalProps) {
  const colors = useTheme();

  const [currentIndex, setCurrentIndex] = useState(initialIndex);
  const [isEditingCaption, setIsEditingCaption] = useState(false);
  const [editingText, setEditingText] = useState("");
  const [infoItem, setInfoItem] = useState<MediaItem | null>(null);
  const [bgTargetItem, setBgTargetItem] = useState<MediaItem | null>(null);
  const [isChromeVisible, setIsChromeVisible] = useState(true);
  const [isZoomed, setIsZoomed] = useState(false);

  const toggleChrome = useCallback(() => {
    setIsChromeVisible((prev) => !prev);
  }, []);

  const flatListRef = useRef<FlatList>(null);

  const activeItem = items[currentIndex] || items[0];

  const handleMomentumScrollEnd = useCallback(
    (e: any) => {
      const offsetX = e.nativeEvent.contentOffset.x;
      const index = Math.round(offsetX / SCREEN_WIDTH);
      if (index >= 0 && index < items.length && index !== currentIndex) {
        setCurrentIndex(index);
        setIsZoomed(false);
        setIsEditingCaption(false);
        setEditingText("");
        Haptics.selectionAsync();
      }
    },
    [currentIndex, items.length],
  );

  const handleSaveCaption = useCallback(() => {
    if (!activeItem) return;
    const trimmed = editingText.trim();
    if (trimmed !== (activeItem.caption || "")) {
      if (onUpdateCaption) {
        onUpdateCaption(activeItem.id, trimmed);
      }
      if (onCommit) {
        onCommit();
      }
    }
    setIsEditingCaption(false);
    setEditingText("");
  }, [activeItem, editingText, onUpdateCaption, onCommit]);

  const handleShare = useCallback(async (item: MediaItem) => {
    const uri = item.localUri || item.url;
    if (!uri) return;
    try {
      const isAvailable = await Sharing.isAvailableAsync();
      if (isAvailable) {
        await Sharing.shareAsync(uri, {
          dialogTitle: item.name || "Share media",
        });
      } else {
        toast.info("Sharing not available on this device");
      }
    } catch (err) {
      console.warn("[MediaPreviewModal] Failed to share file:", err);
    }
  }, []);

  const handleSetAsAppBackground = useCallback(async (item: MediaItem) => {
    setBgTargetItem(null);
    const localUri = item.localUri ?? undefined;
    const remoteUrl =
      item.url && /^https?:\/\//i.test(item.url) ? item.url : undefined;
    if (!localUri && !remoteUrl) return;
    try {
      await updateUserSettings({
        background: {
          type: "image",
          ...(remoteUrl ? { value: remoteUrl } : {}),
          ...(localUri ? { localUri } : {}),
          opacity: 0.55,
        },
      });
      if (!remoteUrl && localUri) {
        await enqueueMediaUpload({
          id: item.id,
          entity: "user_background",
          entityId: getUserSettingsRowId(),
          localUri,
        });
        void processMediaUploadQueue();
      }
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      toast.success("App background updated");
    } catch {
      toast.error("Failed to set app background");
    }
  }, []);

  if (!visible || items.length === 0) return null;

  return (
    <>
      <Modal
        visible={visible}
        transparent
        animationType="fade"
        onRequestClose={onDismiss}>
        <GestureHandlerRootView style={{ flex: 1 }}>
          <View className="flex-1 bg-background">
          <View className="flex-1">
            {/* Header Bar */}
            {isChromeVisible && (
              <AnimatedEntryView className="absolute top-0 pt-safe bg-background/80 w-full flex-row items-center justify-between px-4 pb-3 z-20">
                {/* Close Button */}
                <Pressable
                  onPress={onDismiss}
                  hitSlop={10}
                  accessibilityRole="button"
                  accessibilityLabel="Close preview"
                  className="p-1 gap-2 flex-row">
                  <ArrowLeft size={20} color={colors.text} />
                </Pressable>

                {/* Right Actions: Share, Info, More Menu */}
                <View className="flex-row items-center gap-4">
                  {activeItem && (
                    <>
                      <Pressable
                        onPress={() => {
                          Haptics.selectionAsync();
                          void handleShare(activeItem);
                        }}
                        hitSlop={8}
                        accessibilityRole="button"
                        accessibilityLabel="Share media"
                        className="p-1 active:opacity-70">
                        <Share2 size={22} color={colors.text} />
                      </Pressable>

                      <Pressable
                        onPress={() => {
                          Haptics.selectionAsync();
                          setInfoItem(activeItem);
                        }}
                        hitSlop={8}
                        accessibilityRole="button"
                        accessibilityLabel="File info"
                        className="p-1 active:opacity-70">
                        <Info size={22} color={colors.text} />
                      </Pressable>
                    </>
                  )}

                  <MediaOptionsDropdown
                    variant="dropdown"
                    item={activeItem}
                    visible={false}
                    showShare={false}
                    onSetAsBackground={(item) => {
                      setBgTargetItem(item);
                    }}
                    onOpenNote={onOpenNote}
                    onCopyUrl={onCopyUrl}
                    onAskAgent={onAskAgent}
                    onEditCaption={
                      showCaptionBar
                        ? (item) => {
                            setEditingText(item.caption || "");
                            setIsEditingCaption(true);
                          }
                        : undefined
                    }
                    onRemove={
                      onRemoveMedia
                        ? (id) => {
                            onRemoveMedia(id);
                            if (items.length <= 1) onDismiss();
                          }
                        : undefined
                    }
                  />
                </View>
              </AnimatedEntryView>
            )}

            {/* Swipeable Paging FlatList */}
            <FlatList
              ref={flatListRef}
              data={items}
              keyExtractor={(item) => item.id}
              horizontal
              pagingEnabled
              scrollEnabled={!isZoomed}
              showsHorizontalScrollIndicator={false}
              initialScrollIndex={initialIndex}
              getItemLayout={(_, index) => ({
                length: SCREEN_WIDTH,
                offset: SCREEN_WIDTH * index,
                index,
              })}
              onScrollToIndexFailed={(info) => {
                setTimeout(() => {
                  flatListRef.current?.scrollToIndex({
                    index: info.index,
                    animated: false,
                  });
                }, 50);
              }}
              onMomentumScrollEnd={handleMomentumScrollEnd}
              renderItem={({ item, index }) => {
                const mediaUri = item.localUri || item.url || "";
                const isVideo = isVideoMediaItem(item);
                return (
                  <View
                    style={{
                      width: SCREEN_WIDTH,
                      height: SCREEN_HEIGHT,
                    }}
                    className="items-center justify-center">
                    {item.mediaType === "image" ? (
                      <ZoomableImageSlide
                        uri={mediaUri}
                        isActive={currentIndex === index}
                        onToggleChrome={toggleChrome}
                        onZoomChange={setIsZoomed}
                      />
                    ) : isVideo && mediaUri ? (
                      <VideoPreviewPlayer
                        uri={mediaUri}
                        isActive={currentIndex === index}
                      />
                    ) : item.mediaType === "audio" ? (
                      <AudioPreviewPlayer
                        item={item}
                        isActive={currentIndex === index}
                      />
                    ) : (
                      <FilePreviewCard
                        item={item}
                        onOpen={openMediaFileExternally}
                      />
                    )}
                  </View>
                );
              }}
            />

            {/* Bottom Caption Bar */}
            {showCaptionBar && isChromeVisible && (
              <KeyboardGradualWrapper className="absolute bg-background/90 bottom-0 w-full z-20 pb-2 px-5 items-center pointer-events-box-none">
                <CaptionEditor
                  caption={
                    isEditingCaption ? editingText : activeItem?.caption || ""
                  }
                  isEditing={isEditingCaption}
                  onStartEdit={() => {
                    setEditingText(activeItem?.caption || "");
                    setIsEditingCaption(true);
                  }}
                  onChangeText={setEditingText}
                  onSave={handleSaveCaption}
                />
              </KeyboardGradualWrapper>
            )}

            {/* File Info Sheet (OptionSheet at parent level) */}
            <MediaFileInfoSheet
              item={infoItem}
              visible={!!infoItem}
              onDismiss={() => setInfoItem(null)}
              onEditCaption={
                showCaptionBar
                  ? (item) => {
                      setInfoItem(null);
                      setEditingText(item.caption || "");
                      setIsEditingCaption(true);
                    }
                  : undefined
              }
            />

            {/* Set as Background Context Sheet */}
            <OptionSheet
              isPresented={!!bgTargetItem}
              onDismiss={() => setBgTargetItem(null)}
              title="Set as"
              actions={[
                {
                  label: "Note Background",
                  icon: <ImageIcon size={18} color={colors.text} />,
                  visible: !!onSetNoteBackground,
                  onPress: () => {
                    if (!bgTargetItem) return;
                    const target = bgTargetItem;
                    setBgTargetItem(null);
                    onSetNoteBackground?.(target);
                  },
                },
                {
                  label: "App Background",
                  icon: <Smartphone size={18} color={colors.text} />,
                  onPress: () => {
                    if (bgTargetItem) void handleSetAsAppBackground(bgTargetItem);
                  },
                },
              ]}
            />
            <FeatureSheetHost isModalHost />
          </View>
          </View>
        </GestureHandlerRootView>
      </Modal>

      <StatusBar hidden={isChromeVisible} />
    </>
  );
}

const ZoomableImageSlide = memo(function ZoomableImageSlide({
  uri,
  isActive,
  onToggleChrome,
  onZoomChange,
}: {
  uri: string;
  isActive: boolean;
  onToggleChrome: () => void;
  onZoomChange: (zoomed: boolean) => void;
}) {
  const scale = useSharedValue(1);
  const savedScale = useSharedValue(1);
  const translateX = useSharedValue(0);
  const translateY = useSharedValue(0);
  const savedTranslateX = useSharedValue(0);
  const savedTranslateY = useSharedValue(0);
  const [panEnabled, setPanEnabled] = useState(false);
  const [prevIsActive, setPrevIsActive] = useState(isActive);

  if (prevIsActive !== isActive) {
    setPrevIsActive(isActive);
    if (!isActive) {
      setPanEnabled(false);
    }
  }

  const reportZoom = useCallback(
    (zoomed: boolean) => {
      setPanEnabled(zoomed);
      onZoomChange(zoomed);
    },
    [onZoomChange],
  );

  // Reset zoom shared values when swiping away from this slide
  useEffect(() => {
    if (!isActive) {
      scale.set(1);
      savedScale.set(1);
      translateX.set(0);
      translateY.set(0);
      savedTranslateX.set(0);
      savedTranslateY.set(0);
    }
  }, [isActive, scale, savedScale, translateX, translateY, savedTranslateX, savedTranslateY]);

  const gesture = useMemo(() => {
    const pinch = Gesture.Pinch()
      .onUpdate((e) => {
        const next = Math.min(4, Math.max(0.85, savedScale.get() * e.scale));
        scale.set(next);
      })
      .onEnd(() => {
        const currentScale = scale.get();
        if (currentScale < 1.05) {
          scale.set(withTiming(1, { duration: 180 }));
          savedScale.set(1);
          translateX.set(withTiming(0, { duration: 180 }));
          translateY.set(withTiming(0, { duration: 180 }));
          savedTranslateX.set(0);
          savedTranslateY.set(0);
          scheduleOnRN(reportZoom, false);
        } else {
          savedScale.set(currentScale);
          const maxX = ((currentScale - 1) * SCREEN_WIDTH) / 2;
          const maxY = ((currentScale - 1) * SCREEN_HEIGHT) / 2;
          const clampedX = Math.min(maxX, Math.max(-maxX, translateX.get()));
          const clampedY = Math.min(maxY, Math.max(-maxY, translateY.get()));
          translateX.set(withTiming(clampedX, { duration: 150 }));
          translateY.set(withTiming(clampedY, { duration: 150 }));
          savedTranslateX.set(clampedX);
          savedTranslateY.set(clampedY);
          scheduleOnRN(reportZoom, true);
        }
      });

    const pan = Gesture.Pan()
      .enabled(panEnabled)
      .onUpdate((e) => {
        const currentScale = scale.get();
        const maxX = ((currentScale - 1) * SCREEN_WIDTH) / 2;
        const maxY = ((currentScale - 1) * SCREEN_HEIGHT) / 2;
        translateX.set(
          Math.min(maxX, Math.max(-maxX, savedTranslateX.get() + e.translationX)),
        );
        translateY.set(
          Math.min(maxY, Math.max(-maxY, savedTranslateY.get() + e.translationY)),
        );
      })
      .onEnd(() => {
        savedTranslateX.set(translateX.get());
        savedTranslateY.set(translateY.get());
      });

    const doubleTap = Gesture.Tap()
      .numberOfTaps(2)
      .maxDuration(250)
      .onEnd((e) => {
        if (scale.get() > 1.05) {
          scale.set(withTiming(1, { duration: 200 }));
          savedScale.set(1);
          translateX.set(withTiming(0, { duration: 200 }));
          translateY.set(withTiming(0, { duration: 200 }));
          savedTranslateX.set(0);
          savedTranslateY.set(0);
          scheduleOnRN(reportZoom, false);
        } else {
          const targetScale = 2.5;
          const maxX = ((targetScale - 1) * SCREEN_WIDTH) / 2;
          const maxY = ((targetScale - 1) * SCREEN_HEIGHT) / 2;
          const offsetX = (SCREEN_WIDTH / 2 - e.x) * (targetScale - 1);
          const offsetY = (SCREEN_HEIGHT / 2 - e.y) * (targetScale - 1);
          const clampedX = Math.min(maxX, Math.max(-maxX, offsetX));
          const clampedY = Math.min(maxY, Math.max(-maxY, offsetY));
          scale.set(withTiming(targetScale, { duration: 200 }));
          savedScale.set(targetScale);
          translateX.set(withTiming(clampedX, { duration: 200 }));
          translateY.set(withTiming(clampedY, { duration: 200 }));
          savedTranslateX.set(clampedX);
          savedTranslateY.set(clampedY);
          scheduleOnRN(reportZoom, true);
        }
      });

    const singleTap = Gesture.Tap()
      .numberOfTaps(1)
      .onEnd(() => {
        scheduleOnRN(onToggleChrome);
      });

    return Gesture.Simultaneous(
      pinch,
      pan,
      Gesture.Exclusive(doubleTap, singleTap),
    );
  }, [
    panEnabled,
    scale,
    savedScale,
    translateX,
    translateY,
    savedTranslateX,
    savedTranslateY,
    reportZoom,
    onToggleChrome,
  ]);

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [
      { translateX: translateX.value },
      { translateY: translateY.value },
      { scale: scale.value },
    ],
  }));

  return (
    <GestureDetector gesture={gesture}>
      <Animated.View
        style={[
          {
            width: SCREEN_WIDTH,
            height: SCREEN_HEIGHT,
            alignItems: "center",
            justifyContent: "center",
          },
          animatedStyle,
        ]}>
        <Image
          source={{ uri }}
          style={{ width: "100%", height: "100%" }}
          contentFit="contain"
          transition={200}
        />
      </Animated.View>
    </GestureDetector>
  );
});

interface CaptionEditorProps {
  caption: string;
  isEditing: boolean;
  onStartEdit: () => void;
  onChangeText: (text: string) => void;
  onSave: () => void;
}

function CaptionEditor({
  caption,
  isEditing,
  onStartEdit,
  onChangeText,
  onSave,
}: CaptionEditorProps) {
  const [showMore, setShowMore] = useState(false);
  const colors = useTheme();

  if (isEditing) {
    return (
      <View className="w-full bg-background/95 border border-border rounded-2xl p-3 shadow-2xl">
        <View className="flex-row items-end gap-2">
          <MarkdownEditor
            defaultValue={caption}
            onChangeText={onChangeText}
            // onSubmitEditing={handleSaveCaption}
            onBlur={onSave}
            placeholder="Add a caption..."
            placeholderTextColor={colors.textSecondary}
            // autoFoc us
            // returnKeyType="done"
            style={{
              flex: 1,
              color: colors.text,
              fontSize: 14,
              maxHeight: 120,
              paddingTop: 4,
              paddingBottom: 4,
              paddingHorizontal: 8,
            }}
          />
          <Pressable
            onPress={onSave}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel="Save caption"
            className="w-10 h-10 rounded-full bg-primary items-center justify-center active:opacity-80">
            <Check size={16} color="#ffffff" />
          </Pressable>
        </View>
      </View>
    );
  }

  if (caption.trim().length > 0) {
    const LEN = 40;
    const source =
      caption.length > LEN && !showMore
        ? caption.slice(0, LEN) + "..."
        : caption;

    return (
      <View className="w-full flex-row items-end gap-2">
        <Pressable
          onPress={() => setShowMore((p) => !p)}
          accessibilityRole="button"
          accessibilityLabel="Edit caption"
          className="flex-1 p-1">
          <MarkdownBody source={source} size={14} />
        </Pressable>

        {/*  Edit Button */}
        <Pressable
          onPress={onStartEdit}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel="Edit caption"
          className="p-2">
          <Edit3 size={20} color={colors.primary} />
        </Pressable>
      </View>
    );
  }

  return (
    <Pressable
      onPress={onStartEdit}
      accessibilityRole="button"
      accessibilityLabel="Add caption"
      className="flex-row items-center gap-2 bg-background/60 border border-border rounded-full px-4 py-2 active:opacity-80">
      <MessageSquare size={13} color={colors.textSecondary} />
      <Text className="text-text-secondary text-xs font-medium">
        Add a caption...
      </Text>
    </Pressable>
  );
}

// Clean Fullscreen Audio Player
function AudioPreviewPlayer({
  item,
  isActive,
}: {
  item: MediaItem;
  isActive: boolean;
}) {
  const colors = useTheme();
  const audioUri = item.localUri || item.url;
  const audioMeta = item.metadata as AudioMetadata | undefined;

  const { isPlaying, isBuffering, currentTime, duration, togglePlay, seekTo } =
    useAudioPlayerState(audioUri);

  // Automatically pause playback when swiping away to another slide
  useEffect(() => {
    if (!isActive && isPlaying) {
      togglePlay();
    }
  }, [isActive, isPlaying, togglePlay]);

  const effectiveDuration = duration > 0 ? duration : audioMeta?.duration || 0;
  const progressRatio =
    effectiveDuration > 0
      ? Math.min(1, Math.max(0, currentTime / effectiveDuration))
      : 0;

  return (
    <View className="w-full max-w-sm p-6 items-center justify-center gap-5">
      {/* Waveform Visualization */}
      <View className="w-full px-2">
        <AudioWaveform
          progress={progressRatio}
          onSeek={(ratio) => seekTo(ratio * effectiveDuration)}
          height={52}
          barCount={36}
          activeColor={colors.primary}
          inactiveColor={`${colors.textSecondary}20`}
          interactive={true}
        />
      </View>

      {/* Time Readout */}
      {/* <View className="w-full flex-row items-center justify-between px-1">
        <Text
          style={{ fontVariant: ["tabular-nums"] }}
          className="text-xs font-mono text-text-secondary">
          {formatDuration(currentTime)}
        </Text>
        <Text
          style={{ fontVariant: ["tabular-nums"] }}
          className="text-xs font-mono text-text-secondary">
          {formatDuration(effectiveDuration)}
        </Text>
      </View> */}

      {/* Main Playback Controls */}
      <View className="flex-row items-center justify-center gap-6">
        <Pressable
          onPress={() => {
            Haptics.selectionAsync();
            seekTo(0);
          }}
          hitSlop={8}
          className="w-10 h-10 rounded-full bg-background-element items-center justify-center active:opacity-70">
          <RotateCcw size={18} color={colors.text} />
        </Pressable>

        <Pressable
          onPress={() => {
            Haptics.selectionAsync();
            togglePlay();
          }}
          accessibilityRole="button"
          accessibilityLabel={isPlaying ? "Pause audio" : "Play audio"}
          className="w-16 h-16 rounded-full bg-primary items-center justify-center active:opacity-90 shadow-md">
          {isBuffering ? (
            <ActivityIndicator size="small" color={colors.text} />
          ) : isPlaying ? (
            <Pause size={26} color={colors.text} fill={colors.text} />
          ) : (
            <Play
              size={26}
              color={colors.text}
              fill={colors.text}
              className="ml-1"
            />
          )}
        </Pressable>

        {/* <View className="w-10 h-10" /> */}
        {/* Time Readout */}
        <View className="flex-row items-center justify-between">
          <Text
            style={{ fontVariant: ["tabular-nums"] }}
            className="text-base font-black font-mono text-text">
            {formatDuration(effectiveDuration - currentTime)}
          </Text>
          {/* <Text
            style={{ fontVariant: ["tabular-nums"] }}
            className="text-xs font-mono text-text-secondary">
            {formatDuration(effectiveDuration)}
          </Text> */}
        </View>
      </View>
    </View>
  );
}

// Clean Fullscreen Document / File Card
function FilePreviewCard({
  item,
  onOpen,
}: {
  item: MediaItem;
  onOpen: (item: MediaItem) => Promise<void>;
}) {
  const colors = useTheme();
  const [isOpening, setIsOpening] = useState(false);
  const fileMeta = item.metadata as FileMetadata | undefined;
  const sizeString = formatFileSize(
    fileMeta?.size || (item.metadata as any)?.size,
  );

  const handleOpen = async () => {
    if (isOpening) return;
    setIsOpening(true);
    try {
      await onOpen(item);
    } finally {
      setIsOpening(false);
    }
  };

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Open file externally"
      disabled={isOpening}
      className="w-full items-center justify-center active:opacity-80"
      onPress={() => void handleOpen()}>
      <View className="w-full flex-row max-w-sm p-6 items-center gap-4">
        <View className="w-20 h-20 rounded-3xl bg-primary/15 items-center justify-center border border-primary/30">
          <FileText size={40} color={colors.primary} />
        </View>

        <View className="items-start gap-1 flex-1 min-w-0">
          {item.name ? (
            <Text className="text-base font-semibold text-text" numberOfLines={2}>
              {item.name}
            </Text>
          ) : null}

          <Text className="text-sm font-mono text-text-secondary">
            {capitalize(item.mediaType)} - {sizeString || "Unknown size"}
          </Text>
          <View className="mt-1 flex-row items-center justify-center gap-2 rounded-2xl">
            <ExternalLink size={16} color={colors.primary} />
            <Text className="text-sm font-semibold text-primary">
              {isOpening ? "Opening..." : "Open File"}
            </Text>
          </View>
        </View>
      </View>
    </Pressable>
  );
}
