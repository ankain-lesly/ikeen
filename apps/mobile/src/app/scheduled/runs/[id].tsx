import React, { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Platform,
  Pressable,
  ScrollView,
  Text,
  View,
} from "react-native";
import { Stack, useLocalSearchParams } from "expo-router";
import { useHeaderHeight } from "expo-router/build/react-navigation/elements";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import * as Haptics from "expo-haptics";
import { AlertCircle, MessageSquare, SlidersHorizontal } from "lucide-react-native";
import { formatScheduleSubtitle } from "@repo/utils";

import { AppBackgroundSurface } from "@/components/notes/background-canvas";
import { MarkdownBody } from "@/components/markdown";
import { ScheduleEditSheet } from "@/components/schedules/schedule-edit-sheet";
import {
  useMarkScheduledRunRead,
  useScheduledRun,
} from "@/hooks/use-scheduled-jobs";
import { openAgentChat } from "@/lib/agent-navigation";
import { useTheme } from "@/hooks/use-theme";

function formatFullRunTimestamp(iso: string): string {
  const date = new Date(iso);
  return date.toLocaleString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

export default function ScheduledRunReaderScreen() {
  const colors = useTheme();
  const headerHeight = useHeaderHeight();
  const insets = useSafeAreaInsets();
  const { id } = useLocalSearchParams<{ id: string }>();
  const runId = typeof id === "string" ? id : undefined;

  const { data, isLoading, isError, refetch } = useScheduledRun(runId);
  const markRunRead = useMarkScheduledRunRead();
  const markedRef = useRef<string | null>(null);
  const [isEditOpen, setIsEditOpen] = useState(false);

  const run = data?.run;
  const job = data?.job ?? null;

  useEffect(() => {
    if (run && !run.isRead && markedRef.current !== run.id) {
      markedRef.current = run.id;
      markRunRead.mutate(run.id);
    }
  }, [run, markRunRead]);

  const handleFollowUpInChat = () => {
    if (!run) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    openAgentChat({
      conversationId: job?.conversationId ?? undefined,
      prompt: `Follow up on scheduled run "${run.title}" (Run ID: ${run.id}).`,
    });
  };

  return (
    <View className="flex-1">
      <AppBackgroundSurface />
      <Stack.Screen
        options={{
          headerShown: true,
          headerTransparent: true,
          headerTitle: "",
          headerTintColor: colors.text,
          ...(Platform.OS === "android" && job
            ? {
                headerRight: () => (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Edit schedule"
                    hitSlop={6}
                    onPress={() => {
                      Haptics.selectionAsync();
                      setIsEditOpen(true);
                    }}
                    className="p-2 rounded-full active:opacity-60">
                    <SlidersHorizontal size={19} color={colors.text} />
                  </Pressable>
                ),
              }
            : {}),
        }}
      />
      {Platform.OS === "ios" && job && (
        <Stack.Toolbar placement="right" tintColor={colors.text}>
          <Stack.Toolbar.Button
            icon="slider.horizontal.3"
            onPress={() => {
              Haptics.selectionAsync();
              setIsEditOpen(true);
            }}
          />
        </Stack.Toolbar>
      )}

      {isLoading ? (
        <View className="flex-1 items-center justify-center">
          <ActivityIndicator color={colors.textSecondary} />
        </View>
      ) : isError || !run ? (
        <View className="flex-1 items-center justify-center px-8 gap-3">
          <Text
            style={{ color: colors.text }}
            className="text-base font-medium">
            Could not load update
          </Text>
          <Pressable
            onPress={() => refetch()}
            style={{
              backgroundColor: colors.backgroundElement,
              borderColor: colors.border,
            }}
            className="px-4 py-2 rounded-full border active:opacity-80">
            <Text style={{ color: colors.text }} className="text-sm font-medium">
              Retry
            </Text>
          </Pressable>
        </View>
      ) : (
        <>
          <ScrollView
            className="flex-1"
            contentContainerStyle={{
              paddingTop: headerHeight + 8,
              paddingHorizontal: 18,
              paddingBottom: Math.max(insets.bottom, 16) + 28,
            }}
            showsVerticalScrollIndicator={false}>
            {/* Run Header */}
            <View className="mb-5">
              <Text
                style={{ color: colors.text }}
                className="text-2xl font-semibold leading-tight">
                {run.title}
              </Text>
              <Text
                style={{ color: colors.textSecondary }}
                className="text-xs mt-1.5">
                {formatFullRunTimestamp(run.createdAt)}
                {job ? ` · ${formatScheduleSubtitle(job)}` : ""}
              </Text>
            </View>

            {/* Failure Notice or Markdown Body */}
            {run.status === "failed" ? (
              <View
                style={{
                  backgroundColor: "rgba(239,68,68,0.1)",
                  borderColor: "rgba(239,68,68,0.28)",
                }}
                className="rounded-2xl border p-4 flex-row items-start gap-3">
                <AlertCircle size={18} color="#ef4444" />
                <View className="flex-1">
                  <Text className="text-sm font-semibold text-red-500 mb-1">
                    Scheduled run failed
                  </Text>
                  <Text
                    style={{ color: colors.textSecondary }}
                    className="text-sm leading-5">
                    {run.error || "An unexpected error occurred during execution."}
                  </Text>
                </View>
              </View>
            ) : (
              <MarkdownBody source={run.content} size={16} />
            )}
          </ScrollView>

          {/* Bottom Reader Action Bar */}
          <View
            style={{
              paddingBottom: Math.max(insets.bottom, 12) + 4,
              borderTopColor: colors.border,
            }}
            className="px-4 pt-3 border-t flex-row items-center gap-2.5">
            {run.status === "completed" && (
              <Pressable
                onPress={handleFollowUpInChat}
                style={{ backgroundColor: colors.primary }}
                className="flex-1 flex-row items-center justify-center gap-2 py-3 rounded-full active:opacity-85">
                <MessageSquare size={17} color={colors.foreground} />
                <Text
                  style={{ color: colors.foreground }}
                  className="text-[15px] font-medium">
                  Follow Up
                </Text>
              </Pressable>
            )}
            {job && (
              <Pressable
                onPress={() => {
                  Haptics.selectionAsync();
                  setIsEditOpen(true);
                }}
                style={{
                  backgroundColor: colors.backgroundElement,
                  borderColor: colors.border,
                }}
                className={`flex-row items-center justify-center gap-2 py-3 px-5 rounded-full border active:opacity-80 ${
                  run.status !== "completed" ? "flex-1" : ""
                }`}>
                <SlidersHorizontal size={16} color={colors.text} />
                <Text
                  style={{ color: colors.text }}
                  className="text-[15px] font-medium">
                  Edit
                </Text>
              </Pressable>
            )}
          </View>

          <ScheduleEditSheet
            visible={isEditOpen}
            job={job}
            onClose={() => setIsEditOpen(false)}
            onSubmitPrompt={(prompt, targetJob) =>
              openAgentChat({
                conversationId: targetJob.conversationId ?? undefined,
                prompt,
              })
            }
          />
        </>
      )}
    </View>
  );
}
