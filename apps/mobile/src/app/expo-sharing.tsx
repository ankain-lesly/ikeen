import React, { useCallback, useEffect, useMemo } from "react";
import { ActivityIndicator, Pressable, Text, View } from "react-native";
import { Stack, router, useFocusEffect } from "expo-router";
import * as Linking from "expo-linking";
import { useIncomingShare } from "expo-sharing";
import { StickyNote } from "lucide-react-native";
import { useTheme } from "@/hooks/use-theme";
import {
  ShareTargetView,
  normalizeIncomingShare,
} from "@/components/share/share-target-view";

/**
 * Dedicated Expo Router target for `ikeen://expo-sharing` opened natively
 * by first-party `expo-sharing` whenever content is shared into iKeen on
 * Android or iOS (both cold launch and warm launch).
 */
export default function ExpoSharingScreen() {
  const colors = useTheme();
  const {
    sharedPayloads,
    resolvedSharedPayloads,
    clearSharedPayloads,
    isResolving,
    error,
    refreshSharePayloads,
  } = useIncomingShare();

  // Refresh payloads whenever the screen gains focus or a back-to-back share URL arrives
  useFocusEffect(
    useCallback(() => {
      void refreshSharePayloads();
    }, [refreshSharePayloads]),
  );

  useEffect(() => {
    const subscription = Linking.addEventListener("url", ({ url }) => {
      if (url.includes("expo-sharing")) {
        void refreshSharePayloads();
      }
    });
    return () => subscription.remove();
  }, [refreshSharePayloads]);

  const shareData = useMemo(
    () => normalizeIncomingShare(sharedPayloads, resolvedSharedPayloads),
    [sharedPayloads, resolvedSharedPayloads],
  );

  // Derive a synchronous key from the raw payload values so consecutive shares
  // reset form state cleanly without triggering a mid-mount remount effect.
  const payloadKey = useMemo(
    () =>
      sharedPayloads
        .map((p) => `${p.shareType}:${p.value}`)
        .join("|") || "empty",
    [sharedPayloads],
  );

  const handleClose = useCallback(() => {
    clearSharedPayloads();
    void refreshSharePayloads();
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace("/(drawer)/(tabs)/home");
    }
  }, [clearSharedPayloads, refreshSharePayloads]);

  const handleComplete = useCallback(() => {
    clearSharedPayloads();
    void refreshSharePayloads();
  }, [clearSharedPayloads, refreshSharePayloads]);

  if (shareData) {
    return (
      <ShareTargetView
        key={payloadKey}
        shareData={shareData}
        isResolvingFiles={isResolving}
        onClose={handleClose}
        onComplete={handleComplete}
      />
    );
  }

  if (isResolving) {
    return (
      <View className="flex-1 bg-background items-center justify-center gap-3 pb-safe">
        <Stack.Screen options={{ headerShown: true, title: "Save to iKeen" }} />
        <ActivityIndicator size="small" color={colors.primary} />
        <Text className="text-sm text-text-secondary">
          Loading shared content…
        </Text>
      </View>
    );
  }

  return (
    <View className="flex-1 bg-background items-center justify-center px-6 gap-4 pb-safe">
      <Stack.Screen options={{ headerShown: true, title: "Save to iKeen" }} />
      <StickyNote size={36} color={colors.textSecondary} strokeWidth={1.5} />
      <Text className="text-base font-semibold text-text text-center">
        {error ? "Could not read shared content" : "Nothing to save"}
      </Text>
      {error?.message ? (
        <Text className="text-xs text-text-secondary text-center">
          {error.message}
        </Text>
      ) : null}
      <Pressable
        onPress={handleClose}
        className="mt-2 px-5 h-11 rounded-xl bg-primary items-center justify-center active:opacity-85">
        <Text className="text-sm font-semibold text-primary-foreground">
          Back to Notes
        </Text>
      </Pressable>
    </View>
  );
}
