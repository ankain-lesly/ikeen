import React, { useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  Platform,
  Pressable,
  RefreshControl,
  Text,
  TextInput,
  View,
} from "react-native";
import { Stack, router, useLocalSearchParams } from "expo-router";
import { useHeaderHeight } from "expo-router/build/react-navigation/elements";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import * as Haptics from "expo-haptics";
import {
  AlertCircle,
  CalendarClock,
  Check,
  CheckCheck,
  ChevronDown,
  Search,
  SlidersHorizontal,
  X,
} from "lucide-react-native";
import type { ScheduledJobRunDTO } from "@repo/types";

import { AppBackgroundSurface } from "@/components/notes/background-canvas";
import { OptionSheet, type SheetAction } from "@/components/ui/option-sheet";
import {
  useInfiniteScheduledRuns,
  useMarkAllScheduledRunsRead,
  useScheduledJobs,
} from "@/hooks/use-scheduled-jobs";
import type { ScheduledRunFilterStatus } from "@/lib/api/jobs.api";
import { useTheme } from "@/hooks/use-theme";

function stripMarkdownPreview(raw: string): string {
  return raw
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/[#>*_`~-]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function formatRunTime(iso: string): string {
  const date = new Date(iso);
  const diffMs = Math.max(0, Date.now() - date.getTime());
  const mins = Math.floor(diffMs / 60_000);
  if (mins < 1) return "Just now";
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days < 7) return `${days}d ago`;
  return date.toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

export default function ScheduledRunsScreen() {
  const colors = useTheme();
  const headerHeight = useHeaderHeight();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ jobId?: string }>();

  const [statusFilter, setStatusFilter] =
    useState<ScheduledRunFilterStatus>("all");
  const [selectedJobId, setSelectedJobId] = useState<string | undefined>(
    typeof params.jobId === "string" && params.jobId.trim()
      ? params.jobId.trim()
      : undefined,
  );
  const [searchInput, setSearchInput] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [isFilterSheetOpen, setIsFilterSheetOpen] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedQuery(searchInput.trim());
    }, 250);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const { data: jobs = [] } = useScheduledJobs();
  const {
    data,
    isLoading,
    isRefetching,
    isFetchingNextPage,
    hasNextPage,
    fetchNextPage,
    refetch,
  } = useInfiniteScheduledRuns({
    jobId: selectedJobId,
    status: statusFilter,
    q: debouncedQuery || undefined,
    pageSize: 20,
  });
  const markAllRead = useMarkAllScheduledRunsRead();

  const runs = useMemo(
    () => data?.pages.flatMap((page) => page.runs) ?? [],
    [data],
  );
  const unreadCount = data?.pages[0]?.unreadCount ?? 0;
  const hasFailures = useMemo(
    () => runs.some((r) => r.status === "failed") || statusFilter === "failed",
    [runs, statusFilter],
  );

  const selectedJobTitle = useMemo(() => {
    if (!selectedJobId) return null;
    return jobs.find((j) => j.id === selectedJobId)?.title ?? "Selected schedule";
  }, [jobs, selectedJobId]);

  const scheduleFilterActions: SheetAction[] = useMemo(
    () => [
      {
        label: "All schedules",
        icon: !selectedJobId ? (
          <Check size={18} color={colors.primary} />
        ) : (
          <CalendarClock size={18} color={colors.textSecondary} />
        ),
        onPress: () => {
          setSelectedJobId(undefined);
          setIsFilterSheetOpen(false);
        },
      },
      ...jobs.map((job) => ({
        label: job.title,
        icon:
          selectedJobId === job.id ? (
            <Check size={18} color={colors.primary} />
          ) : (
            <CalendarClock size={18} color={colors.textSecondary} />
          ),
        onPress: () => {
          setSelectedJobId(job.id);
          setIsFilterSheetOpen(false);
        },
      })),
    ],
    [colors.primary, colors.textSecondary, jobs, selectedJobId],
  );

  const handleMarkAllRead = () => {
    if (unreadCount === 0 || markAllRead.isPending) return;
    Haptics.selectionAsync();
    markAllRead.mutate();
  };

  const renderItem = ({ item }: { item: ScheduledJobRunDTO }) => {
    const isFailed = item.status === "failed";
    const preview = isFailed
      ? item.error || "Scheduled run failed"
      : stripMarkdownPreview(item.content) || "Update ready";

    return (
      <Pressable
        onPress={() => {
          Haptics.selectionAsync();
          router.push({
            pathname: "/scheduled/runs/[id]",
            params: { id: item.id },
          });
        }}
        style={{ borderBottomColor: colors.border }}
        className="py-3.5 px-4 border-b active:opacity-70">
        <View className="flex-row items-center gap-2 mb-1">
          <View
            style={{
              backgroundColor: !item.isRead
                ? isFailed
                  ? "#ef4444"
                  : colors.primary
                : "transparent",
            }}
            className="w-2 h-2 rounded-full"
          />
          {isFailed && <AlertCircle size={14} color="#ef4444" />}
          <Text
            style={{ color: colors.text }}
            numberOfLines={1}
            className={`flex-1 text-[15px] ${
              !item.isRead ? "font-semibold" : "font-medium"
            }`}>
            {item.title}
          </Text>
          <Text style={{ color: colors.textSecondary }} className="text-xs">
            {formatRunTime(item.createdAt)}
          </Text>
        </View>
        <Text
          style={{ color: isFailed ? "#ef4444" : colors.textSecondary }}
          numberOfLines={2}
          className="text-sm leading-5 pl-4">
          {preview}
        </Text>
      </Pressable>
    );
  };

  return (
    <View className="flex-1">
      <AppBackgroundSurface />
      <Stack.Screen
        options={{
          headerShown: true,
          headerTransparent: true,
          headerTitle: "Updates",
          headerTintColor: colors.text,
          ...(Platform.OS === "android"
            ? {
                headerRight: () => (
                  <View className="flex-row items-center gap-1">
                    {unreadCount > 0 && (
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel="Mark all read"
                        hitSlop={6}
                        onPress={handleMarkAllRead}
                        className="p-2 rounded-full active:opacity-60">
                        <CheckCheck size={20} color={colors.text} />
                      </Pressable>
                    )}
                    {jobs.length > 0 && (
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel="Filter by schedule"
                        hitSlop={6}
                        onPress={() => {
                          Haptics.selectionAsync();
                          setIsFilterSheetOpen(true);
                        }}
                        className="p-2 rounded-full active:opacity-60">
                        <SlidersHorizontal
                          size={19}
                          color={selectedJobId ? colors.primary : colors.text}
                        />
                      </Pressable>
                    )}
                  </View>
                ),
              }
            : {}),
        }}
      />
      {Platform.OS === "ios" && (
        <Stack.Toolbar placement="right" tintColor={colors.text}>
          {unreadCount > 0 && (
            <Stack.Toolbar.Button
              icon="checkmark.circle"
              onPress={handleMarkAllRead}
            />
          )}
          {jobs.length > 0 && (
            <Stack.Toolbar.Button
              icon="line.3.horizontal.decrease.circle"
              tintColor={selectedJobId ? colors.primary : colors.text}
              onPress={() => {
                Haptics.selectionAsync();
                setIsFilterSheetOpen(true);
              }}
            />
          )}
        </Stack.Toolbar>
      )}

      {/* Search + Structured Filter Bar */}
      <View
        style={{ paddingTop: headerHeight + 6, borderBottomColor: colors.border }}
        className="px-4 pb-3 border-b gap-2.5">
        <View
          style={{
            backgroundColor: colors.backgroundElement,
            borderColor: colors.border,
          }}
          className="flex-row items-center rounded-xl border px-3 py-2 gap-2">
          <Search size={15} color={colors.textSecondary} />
          <TextInput
            value={searchInput}
            onChangeText={setSearchInput}
            placeholder="Search updates..."
            placeholderTextColor={colors.textSecondary}
            style={{ color: colors.text }}
            className="flex-1 text-sm py-0"
            returnKeyType="search"
          />
          {searchInput.length > 0 && (
            <Pressable
              onPress={() => setSearchInput("")}
              hitSlop={8}
              accessibilityLabel="Clear search"
              className="active:opacity-60">
              <X size={15} color={colors.textSecondary} />
            </Pressable>
          )}
        </View>

        <View className="flex-row flex-wrap items-center gap-2">
          {(
            [
              { id: "all", label: "All" },
              {
                id: "unread",
                label: unreadCount > 0 ? `Unread (${unreadCount})` : "Unread",
              },
              ...(hasFailures ? [{ id: "failed", label: "Failed" }] : []),
            ] as { id: ScheduledRunFilterStatus; label: string }[]
          ).map((pill) => {
            const active = statusFilter === pill.id;
            return (
              <Pressable
                key={pill.id}
                onPress={() => {
                  Haptics.selectionAsync();
                  setStatusFilter(pill.id);
                }}
                style={{
                  backgroundColor: active
                    ? colors.primary
                    : colors.backgroundElement,
                  borderColor: active ? colors.primary : colors.border,
                }}
                className="px-3 py-1.5 rounded-full border active:opacity-80">
                <Text
                  style={{ color: active ? colors.foreground : colors.text }}
                  className="text-xs font-medium">
                  {pill.label}
                </Text>
              </Pressable>
            );
          })}

          {jobs.length > 0 && (
            <Pressable
              onPress={() => {
                Haptics.selectionAsync();
                if (selectedJobId) {
                  setSelectedJobId(undefined);
                } else {
                  setIsFilterSheetOpen(true);
                }
              }}
              style={{
                backgroundColor: selectedJobId
                  ? colors.backgroundSelected
                  : colors.backgroundElement,
                borderColor: selectedJobId ? colors.primary : colors.border,
              }}
              className="flex-row items-center gap-1 px-3 py-1.5 rounded-full border active:opacity-80 max-w-[180px]">
              <Text
                numberOfLines={1}
                style={{ color: colors.text }}
                className="text-xs font-medium">
                {selectedJobTitle ?? "All schedules"}
              </Text>
              {selectedJobId ? (
                <X size={12} color={colors.textSecondary} />
              ) : (
                <ChevronDown size={12} color={colors.textSecondary} />
              )}
            </Pressable>
          )}
        </View>
      </View>

      {isLoading ? (
        <View className="flex-1 items-center justify-center">
          <ActivityIndicator color={colors.textSecondary} />
        </View>
      ) : (
        <FlatList
          data={runs}
          keyExtractor={(item) => item.id}
          renderItem={renderItem}
          keyboardShouldPersistTaps="handled"
          onEndReachedThreshold={0.4}
          onEndReached={() => {
            if (hasNextPage && !isFetchingNextPage) {
              void fetchNextPage();
            }
          }}
          contentContainerStyle={{
            paddingBottom: Math.max(insets.bottom, 16) + 16,
            flexGrow: runs.length === 0 ? 1 : 0,
          }}
          refreshControl={
            <RefreshControl
              refreshing={isRefetching}
              onRefresh={refetch}
              tintColor={colors.textSecondary}
            />
          }
          ListFooterComponent={
            isFetchingNextPage ? (
              <View className="py-4 items-center">
                <ActivityIndicator size="small" color={colors.textSecondary} />
              </View>
            ) : null
          }
          ListEmptyComponent={
            <View className="flex-1 items-center justify-center px-8 py-16">
              <Text
                style={{ color: colors.text }}
                className="text-base font-medium mb-1">
                {debouncedQuery
                  ? "No matching updates"
                  : statusFilter === "unread"
                    ? "All caught up"
                    : statusFilter === "failed"
                      ? "No failed runs"
                      : "No updates yet"}
              </Text>
              <Text
                style={{ color: colors.textSecondary }}
                className="text-sm text-center leading-5">
                {debouncedQuery
                  ? "Try a different search term or clear filters."
                  : statusFilter === "unread"
                    ? "You have read all scheduled updates."
                    : "Completed scheduled task outputs will appear here."}
              </Text>
            </View>
          }
        />
      )}

      <OptionSheet
        isPresented={isFilterSheetOpen}
        onDismiss={() => setIsFilterSheetOpen(false)}
        title="Filter by schedule"
        actions={scheduleFilterActions}
      />
    </View>
  );
}
