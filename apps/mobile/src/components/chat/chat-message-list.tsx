import React, { memo, useCallback, useEffect, useRef, useState } from "react";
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
import { Sparkles, Copy, Check, Share2 } from "lucide-react-native";
import * as Clipboard from "expo-clipboard";
import * as Haptics from "expo-haptics";
import { useTheme } from "@/hooks/use-theme";
import { toast } from "@/lib/toast";
import { ChatToolPart } from "./chat-tool-part";
import { MarkdownBody } from "@/components/markdown";

interface MessageListProps {
  messages: UIMessage[];
  isLoading: boolean;
  ListEmptyComponent?: React.ReactElement;
}

export const AGENT_HEADER_HEIGHT = 44;

function getMessageText(message: UIMessage): string {
  if (!Array.isArray(message.parts)) return "";
  return message.parts
    .filter((p): p is { type: "text"; text: string } => p.type === "text")
    .map((p) => p.text)
    .join("");
}

function extractToolPart(part: Record<string, unknown>) {
  if (typeof part.type !== "string") return null;
  if (part.type === "dynamic-tool") {
    return {
      toolCallId: (part.toolCallId as string) || "",
      toolName: (part.toolName as string) || "externalTool",
      args: part.input as Record<string, unknown> | undefined,
      result: part.output,
      state: part.state as string | undefined,
    };
  }
  if (part.type.startsWith("tool-")) {
    return {
      toolCallId: (part.toolCallId as string) || "",
      toolName: part.type.slice("tool-".length),
      args: part.input as Record<string, unknown> | undefined,
      result: part.output,
      state: part.state as string | undefined,
    };
  }
  return null;
}

interface ChatMessageRowProps {
  item: UIMessage;
  isStreamingThis: boolean;
  isCopied: boolean;
  onCopy: (text: string, id?: string) => void;
  onShare: (text: string) => void;
}

const ChatMessageRow = memo(function ChatMessageRow({
  item,
  isStreamingThis,
  isCopied,
  onCopy,
  onShare,
}: ChatMessageRowProps) {
  const colors = useTheme();
  const fullText = getMessageText(item);

  if (item.role === "user") {
    return (
      <View className="mb-4 w-full flex-row justify-end px-4">
        <Pressable
          className="max-w-[85%]"
          onLongPress={() => onCopy(fullText)}
          delayLongPress={400}>
          <View className="flex-1 w-full px-4 py-2.5 rounded-2xl rounded-tr-xs bg-background-element border border-border/80">
            <Text className="text-sm font-normal text-text leading-relaxed">
              {fullText}
            </Text>
          </View>
        </Pressable>
      </View>
    );
  }

  const parts = Array.isArray(item.parts) ? item.parts : [];
  let lastTextPartIndex = -1;
  for (let i = parts.length - 1; i >= 0; i--) {
    if ((parts[i] as { type?: string }).type === "text") {
      lastTextPartIndex = i;
      break;
    }
  }

  return (
    <View className="mb-6 w-full px-4">
      <View className="flex-row items-center gap-2 mb-2">
        <View className="w-5 h-5 rounded-full bg-background-element border border-border/80 items-center justify-center">
          <Sparkles size={11} color={colors.primary} />
        </View>
        <Text className="text-xs font-medium text-text-secondary tracking-tight">
          iKeen
        </Text>
      </View>

      <View className="pl-7 pr-2 w-full">
        {parts.map((rawPart, idx) => {
          const part = rawPart as Record<string, unknown>;
          if (part.type === "text" && typeof part.text === "string" && part.text) {
            return (
              <View key={`${item.id}-text-${idx}`} className="my-1">
                <MarkdownBody
                  source={part.text}
                  size={14}
                  streaming={isStreamingThis && idx === lastTextPartIndex}
                />
              </View>
            );
          }

          const toolPart = extractToolPart(part);
          if (toolPart) {
            return (
              <ChatToolPart
                key={toolPart.toolCallId || `${item.id}-tool-${idx}`}
                toolName={toolPart.toolName}
                args={toolPart.args}
                result={toolPart.result}
                state={toolPart.state}
              />
            );
          }

          return null;
        })}
      </View>

      {fullText && !isStreamingThis ? (
        <View className="flex-row items-center gap-1 pl-7 mt-2">
          <Pressable
            onPress={() => onCopy(fullText, item.id)}
            hitSlop={8}
            accessibilityLabel="Copy message"
            className="w-7 h-7 rounded-lg items-center justify-center bg-transparent active:bg-background-element border border-transparent active:border-border/60">
            {isCopied ? (
              <Check size={13} color={colors.primary} />
            ) : (
              <Copy size={13} color={colors.textSecondary} />
            )}
          </Pressable>

          <Pressable
            onPress={() => onShare(fullText)}
            hitSlop={8}
            accessibilityLabel="Share message"
            className="w-7 h-7 rounded-lg items-center justify-center bg-transparent active:bg-background-element border border-transparent active:border-border/60">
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
  const colors = useTheme();
  const listRef = useRef<FlashListRef<UIMessage>>(null);
  const isNearBottomRef = useRef(true);
  const [copiedId, setCopiedId] = useState<string | null>(null);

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
      />
    ),
    [lastMessageIndex, isLoading, copiedId, handleCopy, handleShare],
  );

  return (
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
          <View className="flex-row items-center gap-2 px-6 py-2">
            <View className="w-5 h-5 rounded-full bg-background-element border border-border/80 items-center justify-center">
              <Sparkles size={11} color={colors.primary} />
            </View>
            <View className="flex-row items-center gap-1.5 ml-1">
              <View className="w-1.5 h-1.5 rounded-full bg-primary animate-pulse" />
              <Text className="text-xs text-text-secondary">Thinking...</Text>
            </View>
          </View>
        ) : null
      }
      showsVerticalScrollIndicator={false}
      keyboardDismissMode="interactive"
      keyboardShouldPersistTaps="always"
    />
  );
}
