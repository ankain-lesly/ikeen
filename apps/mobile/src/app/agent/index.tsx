import React, { useState, useEffect, useMemo, useCallback, useRef } from "react";
import {
  View,
  Text,
  Pressable,
  ActivityIndicator,
} from "react-native";
import { useChat } from "@ai-sdk/react";
import type { UIMessage } from "ai";
import { DefaultChatTransport } from "ai";
import { useLocalSearchParams, useNavigation, useRouter } from "expo-router";
import { DrawerActions } from "expo-router/build/react-navigation";
import * as Haptics from "expo-haptics";
import { Info, Plus, WifiOff } from "lucide-react-native";
import DrawerLeft from "@/assets/svg/drawer-left.svg";
import { useTheme } from "@/hooks/use-theme";
import { useFeatureSheet } from "@/lib/settings/feature-discovery-store";
import { useAuthStore } from "@/lib/auth/auth-store";
import { agentApi } from "@/lib/api/agent.api";
import { useAgentSession } from "@/hooks/use-agent-session";
import {
  ChatMessageList,
  ChatInputBar,
  ChatEmptyState,
  AGENT_HEADER_HEIGHT,
} from "@/components/chat";
import { toast } from "@/lib/toast";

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
  onConsumeInitialPrompt: () => void;
}

function ChatSessionContent({
  conversationId,
  initialMessages,
  initialInput,
  token,
  onTitleUpdate,
  initialPrompt,
  onConsumeInitialPrompt,
}: ChatSessionProps) {
  const [input, setInput] = useState(initialPrompt || initialInput || "");
  const [lastConsumedPrompt, setLastConsumedPrompt] = useState(initialPrompt);
  if (initialPrompt && initialPrompt !== lastConsumedPrompt) {
    setLastConsumedPrompt(initialPrompt);
    setInput(initialPrompt);
  }

  const latestMessagesRef = useRef<UIMessage[]>(initialMessages);
  const latestInputRef = useRef<string>(initialPrompt || initialInput || "");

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
        headers: { Authorization: `Bearer ${token}` },
        prepareSendMessagesRequest: ({ messages, body }) => {
          const rest = { ...(body ?? {}) } as Record<string, unknown>;
          delete rest.id;
          const latestUser = [...messages]
            .reverse()
            .find((m) => m.role === "user");

          return {
            body: {
              ...rest,
              conversationId,
              messages: latestUser ? [latestUser] : messages.slice(-1),
            },
          };
        },
      }),
    [token, conversationId, onTitleUpdate],
  );

  const { messages, sendMessage, status, stop } = useChat({
    transport,
    id: conversationId,
    messages: initialMessages,
    onFinish: ({ messages: finishedMessages }) => {
      latestMessagesRef.current = finishedMessages;
      useAgentSession.getState().updateMessages(finishedMessages);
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
  }, [messages, input]);

  useEffect(() => {
    return () => {
      const store = useAgentSession.getState();
      if (store.session.id === conversationId) {
        if (latestMessagesRef.current.length > 0) {
          store.updateMessages(latestMessagesRef.current);
        }
        store.setInput(latestInputRef.current);
      }
    };
  }, [conversationId]);

  const handleSendText = useCallback(
    async (textToSend: string) => {
      const trimmed = textToSend.trim();
      if (!trimmed || isLoading) return;
      setInput("");
      try {
        await sendMessage({ text: trimmed });
      } catch {
        toast.error("Could not send message");
      }
    },
    [isLoading, sendMessage],
  );

  const handleSelectPrompt = useCallback(
    (prompt: string, autoSubmit?: boolean) => {
      if (autoSubmit) {
        void handleSendText(prompt);
      } else {
        setInput(prompt);
      }
    },
    [handleSendText],
  );

  useEffect(() => {
    if (initialPrompt) {
      onConsumeInitialPrompt();
    }
  }, [initialPrompt, onConsumeInitialPrompt]);

  return (
    <View className="flex-1">
      <ChatMessageList
        messages={messages}
        isLoading={isLoading}
        ListEmptyComponent={
          <ChatEmptyState onSelectPrompt={handleSelectPrompt} />
        }
      />

      <ChatInputBar
        input={input}
        onChangeText={setInput}
        onSubmit={() => void handleSendText(input)}
        isLoading={isLoading}
        onStop={stop}
      />
      <KeyboardGradualAnimation />
    </View>
  );
}

export default function AgentScreen() {
  const router = useRouter();
  const navigation = useNavigation();
  const colors = useTheme();
  const { token } = useAuthStore();
  const { prompt: initialPrompt, conversationId: paramConversationId } =
    useLocalSearchParams<{ prompt?: string; conversationId?: string }>();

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
    router.setParams({ prompt: undefined });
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
          onConsumeInitialPrompt={handleConsumeInitialPrompt}
        />
      )}
    </View>
  );
}
