import React, { useState, useEffect, useMemo, useCallback, useRef } from "react";
import {
  View,
  Text,
  Pressable,
  ActivityIndicator,
} from "react-native";
import { useChat } from "@ai-sdk/react";
import type { FileUIPart, UIMessage } from "ai";
import { DefaultChatTransport } from "ai";
import * as Crypto from "expo-crypto";
import { useLocalSearchParams, useNavigation, useRouter } from "expo-router";
import { DrawerActions } from "expo-router/build/react-navigation";
import * as Haptics from "expo-haptics";
import { Info, Plus, WifiOff } from "lucide-react-native";
import DrawerLeft from "@/assets/svg/drawer-left.svg";
import { useTheme } from "@/hooks/use-theme";
import { useFeatureSheet } from "@/lib/settings/feature-discovery-store";
import { useAuthStore } from "@/lib/auth/auth-store";
import { agentApi, uploadChatAttachment } from "@/lib/api/agent.api";
import { useAgentSession } from "@/hooks/use-agent-session";
import {
  ChatMessageList,
  ChatInputBar,
  ChatEmptyState,
  AGENT_HEADER_HEIGHT,
  type NewChatAttachmentInput,
  type PendingChatAttachment,
} from "@/components/chat";
import { ClarifyingQuestionSheet } from "@/components/chat/clarifying-question-sheet";
import { SCHEDULED_JOBS_KEY } from "@/hooks/use-scheduled-jobs";
import type {
  ClarifyingQuestion,
  ClarifyingQuestionOutput,
} from "@repo/types";
import { toast } from "@/lib/toast";
import {
  CHAT_ATTACHMENT_LIMITS,
  classifyChatAttachmentKind,
  getChatAttachmentMaxBytes,
} from "@repo/utils";

import { fetch as expoFetch } from "expo/fetch";
import { KeyboardGradualAnimation } from "@/components/keyboard-gradual-animation";
import { API_BASE_URL } from "@/lib/api/api-client";
import { useQueryClient } from "@tanstack/react-query";
import { agentQueryKeys } from "@/lib/queries/agents";
import { useNetInfo } from "@react-native-community/netinfo";
import { ThemedText } from "@/components/ui/themed-text";
import { Card } from "@/components/ui/card";
import { HeaderGradient } from "@/hooks/use-header-inset";
import { AppBackgroundSurface } from "@/components/notes/background-canvas";

interface ChatSessionProps {
  conversationId: string;
  initialMessages: UIMessage[];
  initialInput?: string;
  token: string;
  onTitleUpdate: (title: string) => void;
  initialPrompt?: string;
  autoSendInitialPrompt?: boolean;
  onConsumeInitialPrompt: () => void;
}

function ChatSessionContent({
  conversationId,
  initialMessages,
  initialInput,
  token,
  onTitleUpdate,
  initialPrompt,
  autoSendInitialPrompt,
  onConsumeInitialPrompt,
}: ChatSessionProps) {
  const [input, setInput] = useState(
    autoSendInitialPrompt ? "" : initialPrompt || initialInput || "",
  );
  const [attachments, setAttachments] = useState<PendingChatAttachment[]>([]);
  const pendingAttachment = useAgentSession((s) => s.pendingAttachment);
  const clearPendingAttachment = useAgentSession((s) => s.clearPendingAttachment);

  const [lastConsumedPrompt, setLastConsumedPrompt] = useState(initialPrompt);
  if (initialPrompt && initialPrompt !== lastConsumedPrompt) {
    setLastConsumedPrompt(initialPrompt);
    if (!autoSendInitialPrompt) {
      setInput(initialPrompt);
    }
  }

  const [lastConsumedAttachment, setLastConsumedAttachment] =
    useState<typeof pendingAttachment>(null);
  if (pendingAttachment && pendingAttachment !== lastConsumedAttachment) {
    setLastConsumedAttachment(pendingAttachment);
    const kind = classifyChatAttachmentKind(pendingAttachment.mediaType);
    if (
      kind &&
      attachments.length < CHAT_ATTACHMENT_LIMITS.MAX_ATTACHMENTS_PER_MESSAGE
    ) {
      setAttachments((prev) => [
        ...prev,
        {
          id: Crypto.randomUUID(),
          localUri: pendingAttachment.url,
          remoteUrl: pendingAttachment.url,
          mediaType: pendingAttachment.mediaType,
          filename: pendingAttachment.filename,
          kind,
          status: "ready",
        },
      ]);
    }
  }

  const latestMessagesRef = useRef<UIMessage[]>(initialMessages);
  const latestInputRef = useRef<string>(initialPrompt || initialInput || "");
  const attachmentsRef = useRef<PendingChatAttachment[]>([]);
  const isLoadingRef = useRef(false);
  const uploadControllersRef = useRef<Map<string, AbortController>>(new Map());

  const transport = useMemo(
    () =>
      new DefaultChatTransport({
        fetch: (async (reqInput, init) => {
          const res = await (expoFetch as unknown as typeof globalThis.fetch)(
            reqInput,
            init,
          );
          const headerTitle = res.headers.get("X-Agent-Conversation-Title");
          if (headerTitle) {
            try {
              onTitleUpdate(decodeURIComponent(headerTitle));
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

          // Client-side tool continuation (e.g. askUserQuestions) sends the assistant message with output-available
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
    [token, conversationId, onTitleUpdate],
  );

  const queryClient = useQueryClient();

  const { messages, sendMessage, addToolOutput, status, stop } = useChat({
    transport,
    id: conversationId,
    messages: initialMessages,
    onFinish: ({ messages: finishedMessages }) => {
      latestMessagesRef.current = finishedMessages;
      useAgentSession.getState().updateMessages(finishedMessages);
      queryClient.invalidateQueries({ queryKey: SCHEDULED_JOBS_KEY });
    },
    onError: (error: Error) => {
      console.log("[Agent Chat Error]:", error);
      toast.error("Failed to get response from iKeen");
    },
  });

  const isLoading = status === "streaming" || status === "submitted";

  useEffect(() => {
    latestMessagesRef.current = messages;
    latestInputRef.current = input;
    attachmentsRef.current = attachments;
    isLoadingRef.current = isLoading;
  }, [messages, input, attachments, isLoading]);

  useEffect(() => {
    const controllers = uploadControllersRef.current;
    return () => {
      for (const controller of controllers.values()) {
        controller.abort();
      }
      controllers.clear();

      const store = useAgentSession.getState();
      if (store.session.id === conversationId) {
        if (latestMessagesRef.current.length > 0) {
          store.updateMessages(latestMessagesRef.current);
        }
        store.setInput(latestInputRef.current);
      }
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
      if (isLoading) return;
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
    [isLoading, sendMessage],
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

  const [dismissedToolCallId, setDismissedToolCallId] = useState<string | null>(
    null,
  );

  useEffect(() => {
    if (initialPrompt) {
      const promptToRun = initialPrompt;
      const shouldAutoSend = Boolean(autoSendInitialPrompt);
      onConsumeInitialPrompt();
      if (shouldAutoSend) {
        void handleSend(promptToRun);
      }
    }
  }, [initialPrompt, autoSendInitialPrompt, onConsumeInitialPrompt, handleSend]);

  useEffect(() => {
    if (pendingAttachment) {
      clearPendingAttachment();
    }
  }, [pendingAttachment, clearPendingAttachment]);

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
        const input = part.input as { questions?: ClarifyingQuestion[] } | undefined;
        if (Array.isArray(input?.questions) && input.questions.length > 0) {
          return {
            toolCallId: part.toolCallId,
            questions: input.questions,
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

  return (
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
        onDismiss={() => void submitClarification({ answers: {}, skipped: true })}
      />
    </View>
  );
}

export default function AgentScreen() {
  const router = useRouter();
  const navigation = useNavigation();
  const colors = useTheme();
  const { token } = useAuthStore();
  const {
    prompt: initialPrompt,
    autoSend,
    conversationId: paramConversationId,
  } = useLocalSearchParams<{
    prompt?: string;
    autoSend?: string;
    conversationId?: string;
  }>();

  useEffect(() => {
    if (!token) {
      router.push("/(auth)/login");
    }
  }, [token, router]);

  const { isConnected, isInternetReachable } = useNetInfo();
  const isOffline = isConnected === false || isInternetReachable === false;

  // Granular Zustand selectors so token streaming never re-renders AgentScreen
  const sessionId = useAgentSession((s) => s.session.id);
  const sessionTitle = useAgentSession((s) => s.session.title);
  const hasSessionMessages = useAgentSession(
    (s) => s.session.messages.length > 0,
  );
  const setSession = useAgentSession((s) => s.setSession);
  const updateTitle = useAgentSession((s) => s.updateTitle);
  const resetSession = useAgentSession((s) => s.resetSession);

  const [isSwitching, setIsSwitching] = useState(false);
  const { presentGuide } = useFeatureSheet();
  const queryClient = useQueryClient();

  const handleTitleUpdate = useCallback(
    (newTitle: string) => {
      updateTitle(newTitle);
      queryClient.invalidateQueries({
        queryKey: agentQueryKeys.conversations(),
      });
    },
    [queryClient, updateTitle],
  );

  const handleNewChat = useCallback(() => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    resetSession();
    router.setParams({ conversationId: undefined });
  }, [resetSession, router]);

  const handleConsumeInitialPrompt = useCallback(() => {
    router.setParams({ prompt: undefined, autoSend: undefined });
  }, [router]);

  // Sync route param conversation selection from sidebar drawer
  useEffect(() => {
    if (!paramConversationId || paramConversationId === sessionId || !token) {
      return;
    }

    let cancelled = false;

    const loadConversation = async () => {
      try {
        setIsSwitching(true);
        const detail = await agentApi.getConversation(
          paramConversationId,
          token,
        );
        if (cancelled) return;
        const loadedMessages = (detail.messages ?? []) as unknown as UIMessage[];

        setSession({
          id: detail.id,
          title: detail.title || "Untitled Chat",
          messages: Array.isArray(loadedMessages) ? loadedMessages : [],
          input: "",
        });
      } catch (error) {
        if (!cancelled) {
          console.log("[🚨] Failed to load selected conversation:", error);
          toast.error("Failed to load selected conversation");
        }
      } finally {
        if (!cancelled) {
          setIsSwitching(false);
        }
      }
    };

    void loadConversation();

    return () => {
      cancelled = true;
    };
  }, [paramConversationId, sessionId, setSession, token]);

  const handleOpenDrawer = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    navigation.dispatch(DrawerActions.openDrawer());
  };

  if (!token) {
    return null;
  }

  // Snapshot initialMessages & initialInput only when sessionId changes
  const { messages: initialMessages, input: initialInput } =
    useAgentSession.getState().session;

  return (
    <View className="flex-1 pt-safe relative">
      <AppBackgroundSurface />

      <View
        className="z-50 px-4 flex-row items-center absolute top-safe w-full justify-start gap-4"
        style={{ height: AGENT_HEADER_HEIGHT }}>
        <HeaderGradient
          featherOffset={2}
          colors={[colors.background, colors.background, "transparent"]}
          locations={[0.0, 0.35, 1]}
        />

        {/* Left: Drawer Trigger */}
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

        {/* Center: Conversation Title */}
        {sessionTitle && (
          <View className="flex-row items-center gap-2 flex-1">
            <Text
              className="font-medium text-base text-text-secondary"
              numberOfLines={1}>
              {sessionTitle}
            </Text>
          </View>
        )}

        {/* Right: Capabilities Info & New Chat Action */}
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
            onPress={handleNewChat}
            hitSlop={8}
            accessibilityLabel="New Conversation">
            <Card className="flex-row items-center px-2.5 py-1.5 rounded-full">
              <Plus size={20} color={colors.text} />
            </Card>
          </Pressable>
        </View>
      </View>

      {isOffline && !hasSessionMessages && (
        <View className="absolute w-full top-safe-offset-16 px-5 py-2">
          <View className="bg-background-selected p-8 rounded-4xl flex-row gap-6 items-center">
            <WifiOff color={colors.textSecondary} size={24} />
            <ThemedText className="text-[13px] flex-1">
              Sorry. Ikeen chat is not available at the moment. Please check
              your connection and try again
            </ThemedText>
          </View>
        </View>
      )}

      {isSwitching ? (
        <View className="flex-1 items-center justify-center">
          <ActivityIndicator size="large" color={colors.text} />
        </View>
      ) : (
        <ChatSessionContent
          key={sessionId}
          conversationId={sessionId}
          initialMessages={initialMessages}
          initialInput={initialInput}
          token={token}
          onTitleUpdate={handleTitleUpdate}
          initialPrompt={
            typeof initialPrompt === "string" ? initialPrompt : undefined
          }
          autoSendInitialPrompt={autoSend === "1"}
          onConsumeInitialPrompt={handleConsumeInitialPrompt}
        />
      )}
    </View>
  );
}
