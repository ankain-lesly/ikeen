import React, { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  View,
  Text,
  Pressable,
  Share,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from "react-native";
import { FlashList, type FlashListRef } from "@shopify/flash-list";
import type { UIMessage } from "@ai-sdk/react";
import { Copy, Check, Share2 } from "lucide-react-native";
import * as Clipboard from "expo-clipboard";
import * as Haptics from "expo-haptics";
import { useTheme } from "@/hooks/use-theme";
import { toast } from "@/lib/toast";
import { MarkdownBody } from "@/components/markdown";
import { MediaPreviewModal } from "@/components/notes/blocks/media-preview-modal";
import type { MediaItem } from "@/lib/types/notes";
import {
  parseAssistantMessage,
  type ImageArtifact,
} from "./agent-message-parser";
import { AgentStepTrace } from "./agent-step-trace";
import { ChatArtifacts } from "./chat-artifacts";

interface MessageListProps {
  messages: UIMessage[];
  isLoading: boolean;
  ListEmptyComponent?: React.ReactElement;
}

export const AGENT_HEADER_HEIGHT = 44;

function getUserMessageText(message: UIMessage): string {
  if (!Array.isArray(message.parts)) return "";
  return message.parts
    .filter((p): p is { type: "text"; text: string } => p.type === "text")
    .map((p) => p.text)
    .join("");
}

interface ChatMessageRowProps {
  item: UIMessage;
  isStreamingThis: boolean;
  isCopied: boolean;
  onCopy: (text: string, id?: string) => void;
  onShare: (text: string) => void;
  onPreviewImage: (artifact: ImageArtifact) => void;
}

const ChatMessageRow = memo(function ChatMessageRow({
  item,
  isStreamingThis,
  isCopied,
  onCopy,
  onShare,
  onPreviewImage,
}: ChatMessageRowProps) {
  const colors = useTheme();

  if (item.role === "user") {
    const userText = getUserMessageText(item);
    return (
      <View className="mb-5 w-full flex-row justify-end px-4">
        <Pressable
          className="max-w-[85%]"
          onLongPress={() => onCopy(userText)}
          delayLongPress={400}>
          <View className="flex-1 w-full px-4 py-2.5 rounded-2xl rounded-tr-xs bg-background-element border border-border/80">
            <Text className="text-sm font-normal text-text leading-relaxed">
              {userText}
            </Text>
          </View>
        </Pressable>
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

      <ChatArtifacts artifacts={artifacts} onPreviewImage={onPreviewImage} />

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
}: MessageListProps) {
  const listRef = useRef<FlashListRef<UIMessage>>(null);
  const isNearBottomRef = useRef(true);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [previewArtifact, setPreviewArtifact] = useState<ImageArtifact | null>(
    null,
  );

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
      />
    ),
    [lastMessageIndex, isLoading, copiedId, handleCopy, handleShare],
  );

  return (
    <>
      <FlashList
        ref={listRef}
        data={messages}
        keyExtractor={(item) => item.id}
        renderItem={renderItem}
        extraData={{ isLoading, copiedId, lastMessageIndex }}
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
    </>
  );
}
