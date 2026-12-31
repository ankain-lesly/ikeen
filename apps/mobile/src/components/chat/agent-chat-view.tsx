import React, { useState, useEffect, useMemo, useCallback, useRef } from "react";
import { View, Text, Pressable } from "react-native";
import { useChat } from "@ai-sdk/react";
import type { FileUIPart, UIMessage } from "ai";
import { DefaultChatTransport } from "ai";
import * as Crypto from "expo-crypto";
import { useFocusEffect, useNavigation } from "expo-router";
import { DrawerActions } from "expo-router/build/react-navigation";
import * as Haptics from "expo-haptics";
import { Info, Plus, WifiOff } from "lucide-react-native";
import { fetch as expoFetch } from "expo/fetch";
import { useQueryClient } from "@tanstack/react-query";
import { useNetInfo } from "@react-native-community/netinfo";
import type {
  ChatConversationDetail,
  ClarifyingQuestion,
  ClarifyingQuestionOutput,
} from "@repo/types";
import {
  CHAT_ATTACHMENT_LIMITS,
  classifyChatAttachmentKind,
  getChatAttachmentMaxBytes,
} from "@repo/utils";

import DrawerLeft from "@/assets/svg/drawer-left.svg";
import { useTheme } from "@/hooks/use-theme";
import { useFeatureSheet } from "@/lib/settings/feature-discovery-store";
import { uploadChatAttachment } from "@/lib/api/agent.api";
import {
  consumeAgentHandoff,
  subscribeAgentHandoff,
} from "@/lib/agent-navigation";
import {
  ChatMessageList,
  ChatInputBar,
  ChatEmptyState,
  AGENT_HEADER_HEIGHT,
  type NewChatAttachmentInput,
  type PendingChatAttachment,
} from "@/components/chat";
import { ClarifyingQuestionSheet } from "@/components/chat/clarifying-question-sheet";
import {
  SCHEDULED_JOBS_KEY,
  SCHEDULED_RUNS_KEY,
} from "@/hooks/use-scheduled-jobs";
import { toast } from "@/lib/toast";
import { KeyboardGradualAnimation } from "@/components/keyboard-gradual-animation";
import { API_BASE_URL } from "@/lib/api/api-client";
import { agentQueryKeys } from "@/lib/queries/agents";
import { ThemedText } from "@/components/ui/themed-text";
import { Card } from "@/components/ui/card";
import { HeaderGradient } from "@/hooks/use-header-inset";
import { AppBackgroundSurface } from "@/components/notes/background-canvas";

export interface AgentChatViewProps {
  conversationId: string;
  initialMessages?: UIMessage[];
  initialTitle?: string;
  token: string;
  onNewChat: () => void;
}

export function AgentChatView({
  conversationId,
  initialMessages = [],
  initialTitle,
  token,
  onNewChat,
}: AgentChatViewProps) {
  const colors = useTheme();
  const navigation = useNavigation();
  const { presentGuide } = useFeatureSheet();
  const queryClient = useQueryClient();
  const { isConnected, isInternetReachable } = useNetInfo();
  const isOffline = isConnected === false || isInternetReachable === false;

  const [title, setTitle] = useState<string | undefined>(initialTitle);
  const [input, setInput] = useState("");
  const [attachments, setAttachments] = useState<PendingChatAttachment[]>([]);
  const [dismissedToolCallId, setDismissedToolCallId] = useState<string | null>(
    null,
  );

  const latestInputRef = useRef("");
  const attachmentsRef = useRef<PendingChatAttachment[]>([]);
  const isLoadingRef = useRef(false);
  const uploadControllersRef = useRef<Map<string, AbortController>>(new Map());

  const handleTitleUpdate = useCallback(
    (newTitle: string) => {
      setTitle(newTitle);
      queryClient.invalidateQueries({
        queryKey: agentQueryKeys.conversations(),
      });
    },
    [queryClient],
  );

  const transport = useMemo(
    () =>
      new DefaultChatTransport({
        fetch: (async (url: RequestInfo | URL, init?: RequestInit) => {
          const res = await expoFetch(url as string, init as never);
          const encodedTitle = res.headers.get("X-Agent-Conversation-Title");
          if (encodedTitle) {
            try {
              const decoded = decodeURIComponent(encodedTitle);
              if (decoded && decoded !== "New Brainstorm") {
                handleTitleUpdate(decoded);
              }
            } catch {
              // ignore decode failure
            }
          }
          return res;
        }) as typeof globalThis.fetch,
        api: `${API_BASE_URL}/agent/chat`,
        headers: {
          Authorization: `Bearer ${token}`,
          "x-user-timezone":
            Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC",
        },
        prepareSendMessagesRequest: ({ messages, body }) => {
          const rest = { ...(body ?? {}) } as Record<string, unknown>;
          delete rest.id;
          const lastMsg = messages[messages.length - 1];
          const latestUser = [...messages]
            .reverse()
            .find((m) => m.role === "user");

          const outbound =
            lastMsg?.role === "assistant"
              ? [lastMsg]
              : latestUser
                ? [latestUser]
                : messages.slice(-1);

          return {
            body: {
              ...rest,
              conversationId,
              messages: outbound,
            },
          };
        },
      }),
    [token, conversationId, handleTitleUpdate],
  );

  const { messages, sendMessage, addToolOutput, status, stop } = useChat({
    transport,
    id: conversationId,
    messages: initialMessages,
    onFinish: ({ messages: finishedMessages }) => {
      // Keep React Query conversation cache fresh so revisiting this thread is instant
      queryClient.setQueryData<ChatConversationDetail | undefined>(
        agentQueryKeys.conversation(conversationId),
        (prev) =>
          prev
            ? { ...prev, messages: finishedMessages as never }
            : prev,
      );
      queryClient.invalidateQueries({ queryKey: agentQueryKeys.conversations() });
      queryClient.invalidateQueries({ queryKey: SCHEDULED_JOBS_KEY });
      queryClient.invalidateQueries({ queryKey: SCHEDULED_RUNS_KEY });
    },
    onError: (error: Error) => {
      console.log("[Agent Chat Error]:", error);
      toast.error("Failed to get response from iKeen");
    },
  });

  const isLoading = status === "streaming" || status === "submitted";

  useEffect(() => {
    latestInputRef.current = input;
    attachmentsRef.current = attachments;
    isLoadingRef.current = isLoading;
  }, [input, attachments, isLoading]);

  useEffect(() => {
    const controllers = uploadControllersRef.current;
    return () => {
      for (const controller of controllers.values()) {
        controller.abort();
      }
      controllers.clear();
    };
  }, [conversationId]);

  const startUpload = useCallback(
    async (att: PendingChatAttachment, autoSendOnComplete = false) => {
      const controller = new AbortController();
      uploadControllersRef.current.set(att.id, controller);

      try {
        const uploaded = await uploadChatAttachment({
          uri: att.localUri,
          filename: att.filename,
          mediaType: att.mediaType,
          size: att.size,
          token,
          signal: controller.signal,
        });

        uploadControllersRef.current.delete(att.id);

        const readyAttachment: PendingChatAttachment = {
          ...att,
          status: "ready",
          remoteUrl: uploaded.url,
          mediaType: uploaded.mediaType,
          filename: uploaded.filename,
          error: undefined,
        };

        const canAutoSend =
          autoSendOnComplete &&
          !isLoadingRef.current &&
          latestInputRef.current.trim().length === 0;

        if (canAutoSend) {
          setAttachments((prev) => prev.filter((item) => item.id !== att.id));
          const filePart: FileUIPart = {
            type: "file",
            url: uploaded.url,
            mediaType: uploaded.mediaType,
            filename: uploaded.filename,
          };
          try {
            await sendMessage({ files: [filePart] });
          } catch {
            toast.error("Could not send message");
            setAttachments((prev) => [...prev, readyAttachment]);
          }
          return;
        }

        setAttachments((prev) =>
          prev.map((item) => (item.id === att.id ? readyAttachment : item)),
        );
      } catch (err) {
        uploadControllersRef.current.delete(att.id);
        if (controller.signal.aborted) return;
        const message =
          err instanceof Error ? err.message : "Failed to upload attachment";
        toast.error(message);
        setAttachments((prev) =>
          prev.map((item) =>
            item.id === att.id
              ? { ...item, status: "error", error: message }
              : item,
          ),
        );
      }
    },
    [sendMessage, token],
  );

  const enqueueAttachments = useCallback(
    (items: NewChatAttachmentInput[], autoSendSingle = false) => {
      const remaining =
        CHAT_ATTACHMENT_LIMITS.MAX_ATTACHMENTS_PER_MESSAGE -
        attachmentsRef.current.length;
      if (remaining <= 0) {
        toast.error(
          `Maximum ${CHAT_ATTACHMENT_LIMITS.MAX_ATTACHMENTS_PER_MESSAGE} attachments per message`,
        );
        return;
      }

      const toAdd: PendingChatAttachment[] = [];
      for (const item of items.slice(0, remaining)) {
        const kind = classifyChatAttachmentKind(item.mediaType);
        if (!kind) {
          toast.error(`Unsupported file type: ${item.filename}`);
          continue;
        }
        const maxBytes = getChatAttachmentMaxBytes(kind);
        if (typeof item.size === "number" && item.size > maxBytes) {
          const limitLabel =
            maxBytes >= 1024 * 1024
              ? `${Math.round(maxBytes / (1024 * 1024))} MB`
              : `${Math.round(maxBytes / 1024)} KB`;
          toast.error(`${item.filename} exceeds ${limitLabel} limit`);
          continue;
        }
        toAdd.push({
          id: Crypto.randomUUID(),
          localUri: item.localUri,
          mediaType: item.mediaType,
          filename: item.filename,
          kind,
          size: item.size,
          durationSec: item.durationSec,
          status: "uploading",
        });
      }

      if (toAdd.length === 0) return;

      setAttachments((prev) => [...prev, ...toAdd]);
      for (const att of toAdd) {
        void startUpload(att, autoSendSingle && toAdd.length === 1);
      }
    },
    [startUpload],
  );

  const handleVoiceRecorded = useCallback(
    (item: NewChatAttachmentInput) => {
      const shouldAutoSend =
        latestInputRef.current.trim().length === 0 &&
        attachmentsRef.current.length === 0;
      enqueueAttachments([item], shouldAutoSend);
    },
    [enqueueAttachments],
  );

  const handleRemoveAttachment = useCallback((id: string) => {
    const controller = uploadControllersRef.current.get(id);
    if (controller) {
      controller.abort();
      uploadControllersRef.current.delete(id);
    }
    setAttachments((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const handleRetryAttachment = useCallback(
    (id: string) => {
      const target = attachmentsRef.current.find((item) => item.id === id);
      if (!target) return;
      setAttachments((prev) =>
        prev.map((item) =>
          item.id === id
            ? { ...item, status: "uploading", error: undefined }
            : item,
        ),
      );
      void startUpload(target, false);
    },
    [startUpload],
  );

  const handleSend = useCallback(
    async (textToSend: string) => {
      if (isLoadingRef.current) return;
      const currentAttachments = attachmentsRef.current;
      if (currentAttachments.some((a) => a.status === "uploading")) return;

      const trimmed = textToSend.trim();
      const readyAttachments = currentAttachments.filter(
        (a) => a.status === "ready" && Boolean(a.remoteUrl),
      );
      const files: FileUIPart[] = readyAttachments.map((a) => ({
        type: "file",
        url: a.remoteUrl!,
        mediaType: a.mediaType,
        filename: a.filename,
      }));

      if (!trimmed && files.length === 0) return;

      setInput("");
      if (readyAttachments.length > 0) {
        const sentIds = new Set(readyAttachments.map((a) => a.id));
        setAttachments((prev) => prev.filter((a) => !sentIds.has(a.id)));
      }

      try {
        if (trimmed && files.length > 0) {
          await sendMessage({ text: trimmed, files });
        } else if (files.length > 0) {
          await sendMessage({ files });
        } else {
          await sendMessage({ text: trimmed });
        }
      } catch {
        toast.error("Could not send message");
        if (textToSend) {
          setInput((prev) => prev || textToSend);
        }
        if (readyAttachments.length > 0) {
          setAttachments((prev) => [...readyAttachments, ...prev]);
        }
      }
    },
    [sendMessage],
  );

  // Consume one-shot in-memory handoffs (from Library, Notes, Share, Scheduled)
  const applyHandoff = useCallback(() => {
    const handoff = consumeAgentHandoff();
    if (!handoff) return;

    if (handoff.attachment) {
      const kind = classifyChatAttachmentKind(handoff.attachment.mediaType);
      if (kind) {
        const ready: PendingChatAttachment = {
          id: Crypto.randomUUID(),
          localUri: handoff.attachment.url,
          remoteUrl: handoff.attachment.url,
          mediaType: handoff.attachment.mediaType,
          filename: handoff.attachment.filename,
          kind,
          status: "ready",
        };
        setAttachments((prev) =>
          prev.length < CHAT_ATTACHMENT_LIMITS.MAX_ATTACHMENTS_PER_MESSAGE
            ? [...prev, ready]
            : prev,
        );
      }
    }

    if (handoff.prompt?.trim()) {
      void handleSend(handoff.prompt);
    }
  }, [handleSend]);

  useFocusEffect(
    useCallback(() => {
      applyHandoff();
      return subscribeAgentHandoff(applyHandoff);
    }, [applyHandoff]),
  );

  const handleSelectPrompt = useCallback(
    (prompt: string, autoSubmit?: boolean) => {
      if (autoSubmit) {
        void handleSend(prompt);
      } else {
        setInput(prompt);
      }
    },
    [handleSend],
  );

  const pendingClarification = useMemo(() => {
    if (isLoading) return null;
    const last = messages[messages.length - 1];
    if (!last || last.role !== "assistant" || !Array.isArray(last.parts)) {
      return null;
    }
    for (const rawPart of last.parts) {
      const part = rawPart as Record<string, unknown>;
      if (
        part.type === "tool-askUserQuestions" &&
        part.state === "input-available" &&
        typeof part.toolCallId === "string" &&
        part.toolCallId !== dismissedToolCallId
      ) {
        const partInput = part.input as
          | { questions?: ClarifyingQuestion[] }
          | undefined;
        if (
          Array.isArray(partInput?.questions) &&
          partInput.questions.length > 0
        ) {
          return {
            toolCallId: part.toolCallId,
            questions: partInput.questions,
          };
        }
      }
    }
    return null;
  }, [messages, isLoading, dismissedToolCallId]);

  const submitClarification = useCallback(
    async (output: ClarifyingQuestionOutput) => {
      if (!pendingClarification) return;
      const { toolCallId } = pendingClarification;
      setDismissedToolCallId(toolCallId);
      await addToolOutput({
        tool: "askUserQuestions",
        toolCallId,
        output,
      });
      await sendMessage();
    },
    [pendingClarification, addToolOutput, sendMessage],
  );

  const handleOpenDrawer = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    navigation.dispatch(DrawerActions.openDrawer());
  };

  return (
    <View className="flex-1 pt-safe relative">
      <AppBackgroundSurface />

      {/* Header */}
      <View
        className="z-50 px-4 flex-row items-center absolute top-safe w-full justify-start gap-4"
        style={{ height: AGENT_HEADER_HEIGHT }}>
        <HeaderGradient
          featherOffset={2}
          colors={[colors.background, colors.background, "transparent"]}
          locations={[0.0, 0.35, 1]}
        />

        <View className="flex-row items-center gap-3">
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Open conversations drawer"
            hitSlop={8}
            onPress={handleOpenDrawer}
            className="flex-row gap-2 items-center justify-center active:bg-background-element">
            <DrawerLeft width={20} height={20} color={colors.text} />
            <ThemedText type="title" className="text-xl font-semibold">
              Chats
            </ThemedText>
          </Pressable>
        </View>

        {title ? (
          <View className="flex-row items-center gap-2 flex-1">
            <Text
              className="font-medium text-base text-text-secondary"
              numberOfLines={1}>
              {title}
            </Text>
          </View>
        ) : null}

        <View className="ml-auto flex-row items-center gap-2">
          <Pressable
            onPress={() => {
              Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
              presentGuide("agent_capabilities");
            }}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel="What Keen AI can do"
            className="w-8 h-8 rounded-full items-center justify-center active:bg-background-element">
            <Info size={19} color={colors.textSecondary} />
          </Pressable>
          <Pressable
            onPress={() => {
              Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
              onNewChat();
            }}
            hitSlop={8}
            accessibilityLabel="New Conversation">
            <Card className="flex-row items-center px-2.5 py-1.5 rounded-full">
              <Plus size={20} color={colors.text} />
            </Card>
          </Pressable>
        </View>
      </View>

      {isOffline && messages.length === 0 ? (
        <View className="absolute w-full top-safe-offset-16 px-5 py-2">
          <View className="bg-background-selected p-8 rounded-4xl flex-row gap-6 items-center">
            <WifiOff color={colors.textSecondary} size={24} />
            <ThemedText className="text-[13px] flex-1">
              Sorry. Ikeen chat is not available at the moment. Please check
              your connection and try again
            </ThemedText>
          </View>
        </View>
      ) : null}

      <View className="flex-1">
        <ChatMessageList
          messages={messages}
          isLoading={isLoading}
          onSendPrompt={(prompt) => void handleSend(prompt)}
          ListEmptyComponent={
            <ChatEmptyState onSelectPrompt={handleSelectPrompt} />
          }
        />

        <ChatInputBar
          input={input}
          onChangeText={setInput}
          onSubmit={() => void handleSend(input)}
          isLoading={isLoading}
          onStop={stop}
          attachments={attachments}
          onAttachItems={enqueueAttachments}
          onRemoveAttachment={handleRemoveAttachment}
          onRetryAttachment={handleRetryAttachment}
          onVoiceRecorded={handleVoiceRecorded}
        />
        <KeyboardGradualAnimation />

        <ClarifyingQuestionSheet
          visible={Boolean(pendingClarification)}
          questions={pendingClarification?.questions ?? []}
          onSubmit={(output) => void submitClarification(output)}
          onDismiss={() =>
            void submitClarification({ answers: {}, skipped: true })
          }
        />
      </View>
    </View>
  );
}
