import React, { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  View,
  Text,
  Pressable,
  Share,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from "react-native";
import { Image } from "expo-image";
import { FlashList, type FlashListRef } from "@shopify/flash-list";
import type { UIMessage } from "@ai-sdk/react";
import { isFileUIPart, type FileUIPart } from "ai";
import { Copy, Check, FileText, Pause, Play, Share2 } from "lucide-react-native";
import * as Clipboard from "expo-clipboard";
import * as Haptics from "expo-haptics";
import { useTheme } from "@/hooks/use-theme";
import { toast } from "@/lib/toast";
import { MarkdownBody } from "@/components/markdown";
import { MediaPreviewModal } from "@/components/notes/blocks/media-preview-modal";
import { openExternalUrl } from "@/components/notes/open-url-sheet";
import {
  formatDuration,
  useAudioPlayerState,
} from "@/lib/media/use-audio-player";
import type { MediaItem } from "@/lib/types/notes";
import { router } from "expo-router";
import { Calendar, Trash2 } from "lucide-react-native";
import type { ScheduledJobDTO } from "@repo/types";
import { OptionSheet, type SheetAction } from "@/components/ui/option-sheet";
import {
  ScheduleEditSheet,
  buildScheduleTogglePrompt,
} from "@/components/schedules/schedule-edit-sheet";
import { useScheduledJobs } from "@/hooks/use-scheduled-jobs";
import {
  parseAssistantMessage,
  type ImageArtifact,
  type ScheduleArtifact,
} from "./agent-message-parser";
import { AgentStepTrace } from "./agent-step-trace";
import { ChatArtifacts } from "./chat-artifacts";

interface MessageListProps {
  messages: UIMessage[];
  isLoading: boolean;
  ListEmptyComponent?: React.ReactElement;
  onSendPrompt?: (prompt: string) => void;
}

export const AGENT_HEADER_HEIGHT = 44;

function getUserMessageText(message: UIMessage): string {
  if (!Array.isArray(message.parts)) return "";
  return message.parts
    .filter((p): p is { type: "text"; text: string } => p.type === "text")
    .map((p) => p.text)
    .join("");
}

function getUserMessageFiles(message: UIMessage): FileUIPart[] {
  if (!Array.isArray(message.parts)) return [];
  return message.parts.filter(isFileUIPart);
}

function UserAudioAttachmentRow({ url }: { url: string }) {
  const colors = useTheme();
  const { isPlaying, isBuffering, currentTime, duration, togglePlay } =
    useAudioPlayerState(url);

  const progress =
    duration > 0 ? Math.min(1, Math.max(0, currentTime / duration)) : 0;
  const displayTime =
    isPlaying || currentTime > 0
      ? formatDuration(currentTime)
      : duration > 0
        ? formatDuration(duration)
        : "Voice";

  return (
    <Pressable
      onPress={togglePlay}
      accessibilityRole="button"
      accessibilityLabel={isPlaying ? "Pause voice message" : "Play voice message"}
      className="flex-row items-center gap-2.5 px-3 py-2 rounded-2xl rounded-tr-xs bg-background-element border border-border/80 min-w-[180px]">
      <View className="w-7 h-7 rounded-full bg-primary items-center justify-center">
        {isBuffering ? (
          <ActivityIndicator size="small" color={colors.foreground} />
        ) : isPlaying ? (
          <Pause size={13} color={colors.foreground} fill={colors.foreground} />
        ) : (
          <View style={{ marginLeft: 1.5 }}>
            <Play size={13} color={colors.foreground} fill={colors.foreground} />
          </View>
        )}
      </View>
      <View className="flex-1 h-1 rounded-full bg-border overflow-hidden">
        <View
          className="h-full bg-primary rounded-full"
          style={{ width: `${Math.round(progress * 100)}%` }}
        />
      </View>
      <Text
        style={{ fontVariant: ["tabular-nums"] }}
        className="text-xs text-text-secondary">
        {displayTime}
      </Text>
    </Pressable>
  );
}

interface ChatMessageRowProps {
  item: UIMessage;
  isStreamingThis: boolean;
  isCopied: boolean;
  onCopy: (text: string, id?: string) => void;
  onShare: (text: string) => void;
  onPreviewImage: (artifact: ImageArtifact) => void;
  latestScheduleArtifactIds?: ReadonlyMap<string, string>;
  onPressSchedule?: (artifact: ScheduleArtifact) => void;
  onScheduleMenu?: (artifact: ScheduleArtifact) => void;
}

const ChatMessageRow = memo(function ChatMessageRow({
  item,
  isStreamingThis,
  isCopied,
  onCopy,
  onShare,
  onPreviewImage,
  latestScheduleArtifactIds,
  onPressSchedule,
  onScheduleMenu,
}: ChatMessageRowProps) {
  const colors = useTheme();

  if (item.role === "user") {
    const userText = getUserMessageText(item).trim();
    const userFiles = getUserMessageFiles(item);
    const imageFiles = userFiles.filter((f) =>
      f.mediaType?.toLowerCase().startsWith("image/"),
    );
    const audioFiles = userFiles.filter((f) =>
      f.mediaType?.toLowerCase().startsWith("audio/"),
    );
    const docFiles = userFiles.filter(
      (f) =>
        !f.mediaType?.toLowerCase().startsWith("image/") &&
        !f.mediaType?.toLowerCase().startsWith("audio/"),
    );

    return (
      <View className="mb-5 w-full items-end px-4 gap-1.5">
        {imageFiles.length > 0 ? (
          <View className="max-w-[85%] flex-row flex-wrap justify-end gap-1.5">
            {imageFiles.map((file, idx) => (
              <Pressable
                key={`${item.id}-img-${idx}`}
                onPress={() =>
                  onPreviewImage({
                    kind: "image",
                    id: `${item.id}-img-${idx}`,
                    url: file.url,
                    description: file.filename ?? "",
                    isRunning: false,
                  })
                }
                accessibilityRole="button"
                accessibilityLabel={file.filename || "View attached image"}
                className={
                  imageFiles.length === 1
                    ? "w-48 h-48 rounded-2xl overflow-hidden bg-background-element"
                    : "w-28 h-28 rounded-xl overflow-hidden bg-background-element"
                }>
                <Image
                  source={{ uri: file.url }}
                  style={{ width: "100%", height: "100%" }}
                  contentFit="cover"
                />
              </Pressable>
            ))}
          </View>
        ) : null}

        {audioFiles.map((file, idx) => (
          <UserAudioAttachmentRow
            key={`${item.id}-audio-${idx}`}
            url={file.url}
          />
        ))}

        {docFiles.map((file, idx) => (
          <Pressable
            key={`${item.id}-doc-${idx}`}
            onPress={() => openExternalUrl(file.url)}
            accessibilityRole="button"
            accessibilityLabel={`Open ${file.filename || "document"}`}
            className="max-w-[85%] flex-row items-center gap-2 px-3 py-2 rounded-2xl rounded-tr-xs bg-background-element border border-border/80 active:opacity-75">
            <FileText size={15} color={colors.textSecondary} />
            <Text className="text-xs text-text flex-shrink" numberOfLines={1}>
              {file.filename || "Attached document"}
            </Text>
          </Pressable>
        ))}

        {userText ? (
          <Pressable
            className="max-w-[85%]"
            onLongPress={() => onCopy(userText)}
            delayLongPress={400}>
            <View className="px-4 py-2.5 rounded-2xl rounded-tr-xs bg-background-element border border-border/80">
              <Text className="text-sm font-normal text-text leading-relaxed">
                {userText}
              </Text>
            </View>
          </Pressable>
        ) : null}
      </View>
    );
  }

  const { steps, summary, text, artifacts } = parseAssistantMessage(item);

  return (
    <View className="mb-6 w-full px-4">
      <AgentStepTrace
        steps={steps}
        summary={summary}
        isStreaming={isStreamingThis}
      />

      {text ? (
        <MarkdownBody source={text} size={14} streaming={isStreamingThis} />
      ) : null}

      <ChatArtifacts
        artifacts={artifacts}
        latestScheduleArtifactIds={latestScheduleArtifactIds}
        onPreviewImage={onPreviewImage}
        onPressSchedule={onPressSchedule}
        onScheduleMenu={onScheduleMenu}
      />

      {text && !isStreamingThis ? (
        <View className="flex-row items-center gap-1 mt-2">
          <Pressable
            onPress={() => onCopy(text, item.id)}
            hitSlop={8}
            accessibilityLabel="Copy message"
            className="w-7 h-7 rounded-lg items-center justify-center bg-transparent active:bg-background-element">
            {isCopied ? (
              <Check size={13} color={colors.primary} />
            ) : (
              <Copy size={13} color={colors.textSecondary} />
            )}
          </Pressable>

          <Pressable
            onPress={() => onShare(text)}
            hitSlop={8}
            accessibilityLabel="Share message"
            className="w-7 h-7 rounded-lg items-center justify-center bg-transparent active:bg-background-element">
            <Share2 size={13} color={colors.textSecondary} />
          </Pressable>
        </View>
      ) : null}
    </View>
  );
});

export function ChatMessageList({
  messages,
  isLoading,
  ListEmptyComponent,
  onSendPrompt,
}: MessageListProps) {
  const colors = useTheme();
  const listRef = useRef<FlashListRef<UIMessage>>(null);
  const isNearBottomRef = useRef(true);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [previewArtifact, setPreviewArtifact] = useState<ImageArtifact | null>(
    null,
  );
  const [menuArtifact, setMenuArtifact] = useState<ScheduleArtifact | null>(
    null,
  );
  const [editingJob, setEditingJob] = useState<ScheduledJobDTO | null>(null);
  const { data: scheduledJobs = [], refetch: refetchJobs } = useScheduledJobs();

  const latestScheduleArtifactIds = useMemo(() => {
    const map = new Map<string, string>();
    for (const msg of messages) {
      if (msg.role !== "assistant" || !Array.isArray(msg.parts)) continue;
      msg.parts.forEach((rawPart, idx) => {
        const part = rawPart as Record<string, unknown>;
        if (
          part.type === "tool-createScheduledJob" ||
          part.type === "tool-updateScheduledJob" ||
          part.type === "tool-toggleScheduledJob"
        ) {
          const out = part.output as { ok?: boolean; job?: { id?: string } } | undefined;
          if (out?.ok && out.job?.id) {
            const id = (part.toolCallId as string) || `${msg.id}-tool-${idx}`;
            map.set(out.job.id, id);
          }
        }
      });
    }
    return map;
  }, [messages]);

  const handlePressSchedule = useCallback(
    async (artifact: ScheduleArtifact) => {
      const found = scheduledJobs.find((j) => j.id === artifact.jobId);
      if (found) {
        setEditingJob(found);
        return;
      }
      const res = await refetchJobs();
      const refreshed = res.data?.find((j) => j.id === artifact.jobId);
      if (refreshed) {
        setEditingJob(refreshed);
      } else {
        toast.error("Schedule not found");
      }
    },
    [scheduledJobs, refetchJobs],
  );

  const scheduleMenuActions = useMemo<SheetAction[]>(() => {
    if (!menuArtifact) return [];
    const target = menuArtifact;
    const isPaused = target.status === "paused";
    return [
      {
        label: "View all",
        icon: <Calendar size={18} color={colors.text} />,
        onPress: () => {
          setMenuArtifact(null);
          router.push("/scheduled");
        },
      },
      {
        label: isPaused ? "Resume" : "Pause",
        icon: isPaused ? (
          <Play size={18} color={colors.text} />
        ) : (
          <Pause size={18} color={colors.text} />
        ),
        onPress: () => {
          setMenuArtifact(null);
          onSendPrompt?.(
            buildScheduleTogglePrompt(
              target.title,
              isPaused ? "resume" : "pause",
            ),
          );
        },
      },
      {
        label: "Delete",
        icon: <Trash2 size={18} color="#ef4444" />,
        color: "#ef4444",
        onPress: () => {
          setMenuArtifact(null);
          onSendPrompt?.(buildScheduleTogglePrompt(target.title, "delete"));
        },
      },
    ];
  }, [menuArtifact, colors.text, onSendPrompt]);

  const previewItems = useMemo<MediaItem[]>(() => {
    if (!previewArtifact?.url) return [];
    return [
      {
        id: previewArtifact.id,
        mediaType: "image",
        url: previewArtifact.url,
        caption: previewArtifact.description,
      },
    ];
  }, [previewArtifact]);

  const handleScroll = useCallback(
    (event: NativeSyntheticEvent<NativeScrollEvent>) => {
      const { layoutMeasurement, contentOffset, contentSize } = event.nativeEvent;
      isNearBottomRef.current =
        layoutMeasurement.height + contentOffset.y >= contentSize.height - 100;
    },
    [],
  );

  // Follow streaming only while the user is near the bottom
  useEffect(() => {
    if (messages.length > 0 && isNearBottomRef.current) {
      listRef.current?.scrollToEnd({ animated: !isLoading });
    }
  }, [messages, isLoading]);

  const handleCopy = useCallback(async (text: string, id?: string) => {
    try {
      Haptics.selectionAsync();
      await Clipboard.setStringAsync(text);
      if (id) {
        setCopiedId(id);
        setTimeout(
          () => setCopiedId((prev) => (prev === id ? null : prev)),
          2000,
        );
      }
      toast.success("Copied to clipboard");
    } catch {
      toast.error("Failed to copy");
    }
  }, []);

  const handleShare = useCallback(async (text: string) => {
    try {
      Haptics.selectionAsync();
      await Share.share({ message: text });
    } catch (error) {
      console.log("Share error:", error);
    }
  }, []);

  const lastMessageIndex = messages.length - 1;

  const renderItem = useCallback(
    ({ item, index }: { item: UIMessage; index: number }) => (
      <ChatMessageRow
        item={item}
        isStreamingThis={index === lastMessageIndex && isLoading}
        isCopied={copiedId === item.id}
        onCopy={handleCopy}
        onShare={handleShare}
        onPreviewImage={setPreviewArtifact}
        latestScheduleArtifactIds={latestScheduleArtifactIds}
        onPressSchedule={handlePressSchedule}
        onScheduleMenu={setMenuArtifact}
      />
    ),
    [
      lastMessageIndex,
      isLoading,
      copiedId,
      handleCopy,
      handleShare,
      latestScheduleArtifactIds,
      handlePressSchedule,
    ],
  );

  return (
    <>
      <FlashList
        ref={listRef}
        data={messages}
        keyExtractor={(item) => item.id}
        renderItem={renderItem}
        extraData={{
          isLoading,
          copiedId,
          lastMessageIndex,
          latestScheduleArtifactIds,
        }}
        className="flex-1"
        contentContainerStyle={{
          paddingTop: 16 + AGENT_HEADER_HEIGHT,
          paddingBottom: 20,
        }}
        onScroll={handleScroll}
        scrollEventThrottle={32}
        ListEmptyComponent={ListEmptyComponent}
        ListFooterComponent={
          isLoading && messages[lastMessageIndex]?.role === "user" ? (
            <View className="flex-row items-center gap-2 px-4 py-2">
              <View className="w-1.5 h-1.5 rounded-full bg-primary animate-pulse" />
              <Text className="text-[13px] text-text-secondary">Thinking…</Text>
            </View>
          ) : null
        }
        showsVerticalScrollIndicator={false}
        keyboardDismissMode="interactive"
        keyboardShouldPersistTaps="always"
      />

      <MediaPreviewModal
        items={previewItems}
        initialIndex={0}
        visible={previewItems.length > 0}
        onDismiss={() => setPreviewArtifact(null)}
        showCaptionBar={false}
      />

      <OptionSheet
        isPresented={Boolean(menuArtifact)}
        onDismiss={() => setMenuArtifact(null)}
        title={menuArtifact?.title}
        actions={scheduleMenuActions}
      />

      <ScheduleEditSheet
        visible={Boolean(editingJob)}
        job={editingJob}
        onClose={() => setEditingJob(null)}
        onSubmitPrompt={(prompt) => onSendPrompt?.(prompt)}
      />
    </>
  );
}
