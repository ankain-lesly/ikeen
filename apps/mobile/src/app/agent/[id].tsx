import React, { useEffect } from "react";
import { ActivityIndicator, Text, View } from "react-native";
import type { UIMessage } from "ai";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useAuthStore } from "@/lib/auth/auth-store";
import { useTheme } from "@/hooks/use-theme";
import { useConversationQuery } from "@/lib/queries/agents";
import { openAgentChat } from "@/lib/agent-navigation";
import { AgentChatView } from "@/components/chat/agent-chat-view";
import { AppBackgroundSurface } from "@/components/notes/background-canvas";

export default function AgentConversationScreen() {
  const router = useRouter();
  const colors = useTheme();
  const { token } = useAuthStore();
  const { id } = useLocalSearchParams<{ id: string }>();

  useEffect(() => {
    if (!token) {
      router.push("/(auth)/login");
    }
  }, [token, router]);

  const { data, isLoading, isError } = useConversationQuery(id);

  if (!token || !id) return null;

  if (isLoading && !data) {
    return (
      <View className="flex-1 items-center justify-center">
        <AppBackgroundSurface />
        <ActivityIndicator size="large" color={colors.text} />
      </View>
    );
  }

  if (isError || !data) {
    return (
      <View className="flex-1 items-center justify-center px-6">
        <AppBackgroundSurface />
        <Text style={{ color: colors.textSecondary }} className="text-sm text-center">
          Could not load this conversation.
        </Text>
      </View>
    );
  }

  const initialMessages = (Array.isArray(data.messages)
    ? data.messages
    : []) as unknown as UIMessage[];

  return (
    <AgentChatView
      key={data.id}
      conversationId={data.id}
      initialMessages={initialMessages}
      initialTitle={data.title || "Untitled Chat"}
      token={token}
      onNewChat={() => openAgentChat({ replace: true })}
    />
  );
}
