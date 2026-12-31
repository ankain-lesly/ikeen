import React, { useEffect, useState } from "react";
import * as Crypto from "expo-crypto";
import { useRouter } from "expo-router";
import { useAuthStore } from "@/lib/auth/auth-store";
import { AgentChatView } from "@/components/chat/agent-chat-view";

export default function NewAgentChatScreen() {
  const router = useRouter();
  const { token } = useAuthStore();
  const [conversationId, setConversationId] = useState(() =>
    Crypto.randomUUID(),
  );

  useEffect(() => {
    if (!token) {
      router.push("/(auth)/login");
    }
  }, [token, router]);

  if (!token) return null;

  return (
    <AgentChatView
      key={conversationId}
      conversationId={conversationId}
      token={token}
      onNewChat={() => setConversationId(Crypto.randomUUID())}
    />
  );
}
