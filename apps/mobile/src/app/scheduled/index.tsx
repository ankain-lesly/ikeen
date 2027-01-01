import React, { useCallback, useState } from "react";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  Text,
  TextInput,
  View,
} from "react-native";
import { Stack, router } from "expo-router";
import { useHeaderHeight } from "expo-router/react-navigation";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import * as Haptics from "expo-haptics";
import {
  ArrowUp,
  CalendarPlus,
  Inbox,
  Pause,
  Play,
  Plus,
  Trash2,
  Zap,
} from "lucide-react-native";
import type { ScheduledJobDTO } from "@repo/types";
import { formatScheduleSubtitle } from "@repo/utils";
import { toast } from "@/lib/toast";

import { AppBackgroundSurface } from "@/components/notes/background-canvas";
import {
  ScheduleCard,
  type ScheduleCardMenuItem,
} from "@/components/schedules/schedule-card";
import {
  ScheduleEditSheet,
  buildScheduleTogglePrompt,
} from "@/components/schedules/schedule-edit-sheet";
import {
  useRunScheduledJobNow,
  useScheduledJobs,
  useScheduledRuns,
} from "@/hooks/use-scheduled-jobs";
import { openAgentChat } from "@/lib/agent-navigation";
import { useTheme } from "@/hooks/use-theme";

const SUGGESTED_STARTERS = [
  {
    id: "headline-brief",
    title: "Send me a daily headline briefing",
    subtitle: "Every day at 8 AM",
    prompt:
      "Schedule a daily headline briefing every day at 8:00 AM. Deliver the top 5 most important tech, AI, and world news stories from the past 24 hours as scannable bullets with a 1-sentence takeaway and source link for each. Keep the total brief under 250 words.",
  },
  {
    id: "workout",
    title: "Create a 20 min daily workout",
    subtitle: "Every day at 6 AM",
    prompt:
      "Schedule my morning workout every day at 6:00 AM. Give me a 15-20 minute bodyweight strength workout following a weekly plan, with the exact exercises, sets, reps, and rest times for that day, plus a 2-minute warm-up and cool-down. Rotate through the week: Day 1 push, Day 2 legs, Day 3 pull/core, Day 4 push, Day 5 legs, Day 6 full-body, Day 7 rest/mobility. Keep it doable with no equipment.",
  },
  {
    id: "trivia",
    title: "Get a daily trivia quiz",
    subtitle: "Every day at 12 PM",
    prompt:
      "Send me daily trivia questions every day at 12:00 PM: three fun multiple-choice trivia questions with 4 options (A, B, C, D). Rotate topics daily to keep it fresh — mix science, history, pop culture, sports, music, and geography. Do not include the correct answers upfront; let me guess first, then reveal the answers and keep score.",
  },
  {
    id: "weekly-recap",
    title: "Review weekly notes & action items",
    subtitle: "Every Sunday at 8 PM",
    prompt:
      "Schedule a weekly review every Sunday at 8:00 PM. Check my recent notes and pending reminders, then summarize: (1) completed highlights from this week, (2) open action items and upcoming deadlines, and (3) top 3 priorities to focus on Monday morning. Keep it concise and actionable.",
  },
] as const;

export default function ScheduledScreen() {
  const colors = useTheme();
  const headerHeight = useHeaderHeight();
  const insets = useSafeAreaInsets();
  const { data: jobs = [], isLoading, isRefetching, refetch } = useScheduledJobs();
  const { data: runsData } = useScheduledRuns({ limit: 5 });
  const unreadCount = runsData?.unreadCount ?? 0;
  const runNow = useRunScheduledJobNow();

  const [editingJob, setEditingJob] = useState<ScheduledJobDTO | null>(null);
  const [promptInput, setPromptInput] = useState("");

  const launchScheduleChat = useCallback(
    (prompt: string, conversationId?: string | null) => {
      const trimmed = prompt.trim();
      if (!trimmed) return;
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      setPromptInput("");
      openAgentChat({
        conversationId: conversationId ?? undefined,
        prompt: trimmed,
      });
    },
    [],
  );

  const openUpdatesFeed = useCallback((jobId?: string) => {
    Haptics.selectionAsync();
    if (jobId) {
      router.push({ pathname: "/scheduled/runs", params: { jobId } });
    } else {
      router.push("/scheduled/runs");
    }
  }, []);

  const getJobMenuItems = useCallback(
    (job: ScheduledJobDTO): ScheduleCardMenuItem[] => {
      const isPaused = job.status === "paused";
      return [
        {
          label: "View updates",
          icon: <Inbox size={18} color={colors.text} />,
          onPress: () => openUpdatesFeed(job.id),
        },
        {
          label: isPaused ? "Resume" : "Pause",
          icon: isPaused ? (
            <Play size={18} color={colors.text} />
          ) : (
            <Pause size={18} color={colors.text} />
          ),
          onPress: () =>
            launchScheduleChat(
              buildScheduleTogglePrompt(
                job.title,
                isPaused ? "resume" : "pause",
                job.id,
              ),
              job.conversationId,
            ),
        },
        {
          label: "Run now",
          icon: <Zap size={18} color={colors.text} />,
          onPress: () => {
            toast(`Running "${job.title}"…`);
            runNow.mutate(job.id, {
              onSuccess: (res) => {
                toast.success(`"${job.title}" finished`);
                if (res.runId) {
                  router.push({
                    pathname: "/scheduled/runs/[id]",
                    params: { id: res.runId },
                  });
                }
              },
              onError: () => toast.error(`Failed to run "${job.title}"`),
            });
          },
        },
        {
          label: "Delete",
          icon: <Trash2 size={18} color="#ef4444" />,
          color: "#ef4444",
          onPress: () =>
            launchScheduleChat(
              buildScheduleTogglePrompt(job.title, "delete", job.id),
              job.conversationId,
            ),
        },
      ];
    },
    [colors.text, launchScheduleChat, openUpdatesFeed, runNow],
  );

  return (
    <View className="flex-1">
      <AppBackgroundSurface />
      <Stack.Screen
        options={{
          headerShown: true,
          headerTransparent: true,
          headerTitle: "Scheduled",
          headerTintColor: colors.text,
          ...(Platform.OS === "android"
            ? {
                headerRight: () => (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="View updates"
                    hitSlop={6}
                    onPress={() => openUpdatesFeed()}
                    className="p-2 rounded-full active:opacity-60 relative">
                    <Inbox size={20} color={colors.text} />
                    {unreadCount > 0 && (
                      <View
                        style={{ backgroundColor: colors.primary }}
                        className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full"
                      />
                    )}
                  </Pressable>
                ),
              }
            : {}),
        }}
      />
      {Platform.OS === "ios" && (
        <Stack.Toolbar placement="right" tintColor={colors.text}>
          <Stack.Toolbar.Button
            icon={unreadCount > 0 ? "tray.full.fill" : "tray"}
            tintColor={unreadCount > 0 ? colors.primary : colors.text}
            onPress={() => openUpdatesFeed()}
          />
        </Stack.Toolbar>
      )}

      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : "height"}
        className="flex-1">
        <ScrollView
          contentContainerStyle={{
            paddingTop: headerHeight + 8,
            paddingHorizontal: 16,
            paddingBottom: 24,
            gap: 12,
          }}
          keyboardShouldPersistTaps="handled"
          refreshControl={
            <RefreshControl
              refreshing={isRefetching}
              onRefresh={() => {
                void refetch();
              }}
              tintColor={colors.textSecondary}
            />
          }>
          {isLoading ? (
            <View className="py-12 items-center">
              <ActivityIndicator color={colors.textSecondary} />
            </View>
          ) : jobs.length > 0 ? (
            <View className="gap-2.5">
              {jobs.map((job) => (
                <ScheduleCard
                  key={job.id}
                  title={job.title}
                  subtitle={formatScheduleSubtitle(job)}
                  muted={job.status === "paused"}
                  runsCount={job.runsCount ?? 0}
                  unreadRunsCount={job.unreadRunsCount ?? 0}
                  onPress={() => setEditingJob(job)}
                  onPressRuns={() => openUpdatesFeed(job.id)}
                  menuItems={getJobMenuItems(job)}
                />
              ))}
            </View>
          ) : (
            <View className="py-6 px-2">
              <Text
                style={{ color: colors.textSecondary }}
                className="text-sm leading-relaxed">
                No scheduled tasks yet. Pick a suggestion below or describe what
                you want iKeen to run on a schedule.
              </Text>
            </View>
          )}

          {/* Suggested Starters */}
          <Text
            style={{ color: colors.textSecondary }}
            className="text-xs font-medium mt-3 mb-0.5 px-1">
            Suggested
          </Text>

          <View className="gap-2.5">
            {SUGGESTED_STARTERS.map((starter) => (
              <Pressable
                key={starter.id}
                onPress={() => launchScheduleChat(starter.prompt)}
                style={{
                  backgroundColor: colors.backgroundElement,
                  borderColor: colors.border,
                }}
                className="flex-row items-center rounded-2xl border px-4 py-3.5 gap-3.5 active:opacity-80">
                <CalendarPlus size={18} color={colors.text} />
                <View className="flex-1 min-w-0">
                  <Text
                    style={{ color: colors.text }}
                    numberOfLines={1}
                    className="text-[15px] font-medium">
                    {starter.title}
                  </Text>
                  <Text
                    style={{ color: colors.textSecondary }}
                    numberOfLines={1}
                    className="text-xs mt-0.5">
                    {starter.subtitle}
                  </Text>
                </View>
                <Plus size={18} color={colors.textSecondary} />
              </Pressable>
            ))}
          </View>
        </ScrollView>

        {/* Bottom Schedule Composer */}
        <View
          style={{
            paddingBottom: Math.max(insets.bottom, 12) + 4,
            paddingHorizontal: 16,
            paddingTop: 8,
          }}>
          <View
            style={{
              backgroundColor: colors.backgroundElement,
              borderColor: colors.border,
            }}
            className="flex-row items-center rounded-3xl border px-4 py-2 gap-2">
            <TextInput
              value={promptInput}
              onChangeText={setPromptInput}
              placeholder="Schedule a task..."
              placeholderTextColor={colors.textSecondary}
              style={{ color: colors.text }}
              className="flex-1 text-[15px] py-2"
              returnKeyType="send"
              onSubmitEditing={() => launchScheduleChat(promptInput)}
            />
            <Pressable
              onPress={() => launchScheduleChat(promptInput)}
              disabled={!promptInput.trim()}
              style={{
                backgroundColor: promptInput.trim()
                  ? colors.primary
                  : colors.backgroundSelected,
              }}
              className="w-9 h-9 rounded-full items-center justify-center active:opacity-80">
              <ArrowUp
                size={18}
                color={promptInput.trim() ? "#fff" : colors.textSecondary}
              />
            </Pressable>
          </View>
        </View>
      </KeyboardAvoidingView>

      <ScheduleEditSheet
        visible={Boolean(editingJob)}
        job={editingJob}
        onClose={() => setEditingJob(null)}
        onSubmitPrompt={(prompt, job) =>
          launchScheduleChat(prompt, job.conversationId)
        }
      />
    </View>
  );
}
