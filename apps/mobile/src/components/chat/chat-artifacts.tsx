import React, { memo } from "react";
import { View, Text, Pressable, ActivityIndicator } from "react-native";
import { Image } from "expo-image";
import * as Haptics from "expo-haptics";
import { useTheme } from "@/hooks/use-theme";
import type { ChatArtifact, ImageArtifact } from "./agent-message-parser";

interface ChatArtifactsProps {
  artifacts: ChatArtifact[];
  onPreviewImage: (artifact: ImageArtifact) => void;
}

export const ChatArtifacts = memo(function ChatArtifacts({
  artifacts,
  onPreviewImage,
}: ChatArtifactsProps) {
  const colors = useTheme();

  if (artifacts.length === 0) return null;

  return (
    <View className="mt-2.5 gap-2">
      {artifacts.map((artifact) => {
        switch (artifact.kind) {
          case "image": {
            if (artifact.error && !artifact.url) {
              return (
                <Text key={artifact.id} className="text-xs text-red-500">
                  {artifact.error}
                </Text>
              );
            }

            if (artifact.isRunning || !artifact.url) {
              return (
                <View
                  key={artifact.id}
                  className="rounded-2xl overflow-hidden aspect-video w-full bg-background-element/60 items-center justify-center">
                  <ActivityIndicator size="small" color={colors.textSecondary} />
                </View>
              );
            }

            return (
              <Pressable
                key={artifact.id}
                onPress={() => {
                  Haptics.selectionAsync();
                  onPreviewImage(artifact);
                }}
                accessibilityRole="imagebutton"
                accessibilityLabel={artifact.description}
                className="rounded-2xl overflow-hidden aspect-video w-full active:opacity-90">
                <Image
                  source={{ uri: artifact.url }}
                  style={{ width: "100%", height: "100%" }}
                  contentFit="cover"
                  transition={180}
                />
              </Pressable>
            );
          }
        }
      })}
    </View>
  );
});
