import React, { memo } from "react";
import { Text, TouchableOpacity, View } from "react-native";
import type { ChatConversationSummary } from "@repo/types";

export interface ConversationDrawerItemProps {
  conversation: ChatConversationSummary;
  isActive: boolean;
  onSelect: (id: string) => void;
  onLongPress: (conversation: ChatConversationSummary) => void;
}

export const ConversationDrawerItem = memo(function ConversationDrawerItem({
  conversation,
  isActive,
  onSelect,
  onLongPress,
}: ConversationDrawerItemProps) {
  return (
    <TouchableOpacity
      activeOpacity={0.7}
      onPress={() => onSelect(conversation.id)}
      onLongPress={() => onLongPress(conversation)}
      className="flex-row items-center py-1.5 px-3 rounded-xl gap-2.5">
      <View className="flex-1 min-w-0">
        <Text
          numberOfLines={1}
          className={`text-sm ${
            isActive ? "font-semibold text-text-secondary" : "font-normal text-text"
          }`}>
          {conversation.title || "Untitled Chat"}
        </Text>
      </View>
    </TouchableOpacity>
  );
});
