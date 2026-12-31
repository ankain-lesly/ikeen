import { useCallback, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  NativeScrollEvent,
  NativeSyntheticEvent,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { DrawerContentScrollView } from "expo-router/drawer";
import { useGlobalSearchParams, useNavigation, useRouter } from "expo-router";
import { DrawerActions } from "expo-router/build/react-navigation";
import { CalendarClock, FileText, Images, Plus, RefreshCw, Sparkles, Trash2 } from "lucide-react-native";
import * as Haptics from "expo-haptics";
import type { ChatConversationSummary } from "@repo/types";

import { ThemedText } from "@/components/ui/themed-text";
import { NewBadge } from "@/components/ui/new-badge";
import { OptionSheet, type SheetAction } from "@/components/ui/option-sheet";
import { useFeatureSheet } from "@/lib/settings/feature-discovery-store";
import { useTheme } from "@/hooks/use-theme";
import { HeaderGradient, useHeaderInset } from "@/hooks/use-header-inset";
import {
  useDeleteConversationMutation,
  useInfiniteConversations,
} from "@/lib/queries/agents";
import { ConversationDrawerItem } from "@/components/chat";
import { useScheduledRuns } from "@/hooks/use-scheduled-jobs";
import { openAgentChat } from "@/lib/agent-navigation";
import { DrawerNavItemProps, DrawerNavSection } from "./drawer-nav-items";
import { hex2RGBA } from "@repo/utils";

function formatShortRelativeTime(iso: string): string {
  const diffMs = Math.max(0, Date.now() - new Date(iso).getTime());
  const mins = Math.floor(diffMs / 60_000);
  if (mins < 1) return "now";
  if (mins < 60) return `${mins}m`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h`;
  const days = Math.floor(hrs / 24);
  if (days < 7) return `${days}d`;
  return new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

export function AgentDrawerContent(props: any) {
  const colors = useTheme();
  const router = useRouter();
  const navigation = useNavigation();
  const { triggerFeature } = useFeatureSheet();
  const { id: activeConversationId } = useGlobalSearchParams<{ id?: string }>();

  // Header insets & gradient
  const { insets, insetHeight, height } = useHeaderInset(40);

  // Native Infinite Query for chat history
  const {
    data,
    fetchNextPage,
    hasNextPage,
    isFetchingNextPage,
    isLoading,
    isError,
    refetch,
  } = useInfiniteConversations(20);

  const conversations = useMemo(() => {
    return data?.pages.flatMap((page) => page.conversations ?? []) ?? [];
  }, [data]);

  const deleteMutation = useDeleteConversationMutation();
  const [selectedConversation, setSelectedConversation] =
    useState<ChatConversationSummary | null>(null);

  // Scroll pagination trigger near bottom
  const handleScrollEnd = useCallback(
    (event: NativeSyntheticEvent<NativeScrollEvent>) => {
      const { layoutMeasurement, contentOffset, contentSize } =
        event.nativeEvent;
      const paddingToBottom = 80;
      const isNearBottom =
        layoutMeasurement.height + contentOffset.y >=
        contentSize.height - paddingToBottom;

      if (isNearBottom && hasNextPage && !isFetchingNextPage) {
        fetchNextPage();
      }
    },
    [hasNextPage, isFetchingNextPage, fetchNextPage],
  );

  const closeDrawer = useCallback(() => {
    if (typeof props.navigation?.closeDrawer === "function") {
      props.navigation.closeDrawer();
    } else if (props.navigation?.dispatch) {
      props.navigation.dispatch(DrawerActions.closeDrawer());
    } else {
      navigation.dispatch(DrawerActions.closeDrawer());
    }
  }, [props.navigation, navigation]);

  const handleNewChat = useCallback(() => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    closeDrawer();
    openAgentChat({ replace: true });
  }, [closeDrawer]);

  const handleSelectConversation = useCallback(
    (id: string) => {
      Haptics.selectionAsync();
      closeDrawer();
      openAgentChat({ conversationId: id, replace: true });
    },
    [closeDrawer],
  );

  const handleDeleteConversation = useCallback(
    (id: string, title: string) => {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
      Alert.alert(
        "Delete Conversation",
        `Are you sure you want to delete "${title || "this conversation"}"?`,
        [
          { text: "Cancel", style: "cancel" },
          {
            text: "Delete",
            style: "destructive",
            onPress: () => {
              deleteMutation.mutate(
                { id, title },
                {
                  onSuccess: () => {
                    if (activeConversationId === id) {
                      handleNewChat();
                    }
                  },
                },
              );
            },
          },
        ],
      );
    },
    [deleteMutation, activeConversationId, handleNewChat],
  );

  const sheetActions: SheetAction[] = useMemo(
    () =>
      selectedConversation
        ? [
            {
              label: "Delete conversation",
              icon: <Trash2 size={18} color="#ef4444" />,
              color: "#ef4444",
              onPress: () => {
                const target = selectedConversation;
                setSelectedConversation(null);
                handleDeleteConversation(target.id, target.title);
              },
            },
          ]
        : [],
    [selectedConversation, handleDeleteConversation],
  );

  const { data: runsData } = useScheduledRuns({ limit: 5 });
  const recentRuns = runsData?.runs ?? [];
  const unreadRunsCount = runsData?.unreadCount ?? 0;

  // Navigation Items
  const navItems: DrawerNavItemProps[] = useMemo(
    () => [
      {
        name: "New Chat",
        icon: Plus,
        onPress: handleNewChat,
      },
      {
        name: "Notes",
        icon: FileText,
        path: "/notes",
      },
      {
        name: "Scheduled",
        icon: CalendarClock,
        onPress: () => {
          closeDrawer();
          router.push("/scheduled");
        },
        badge:
          unreadRunsCount > 0 ? (
            <View
              style={{ backgroundColor: colors.primary }}
              className="min-w-[20px] h-5 px-1.5 rounded-full items-center justify-center">
              <Text
                style={{ color: colors.foreground }}
                className="text-[11px] font-semibold">
                {unreadRunsCount > 99 ? "99+" : unreadRunsCount}
              </Text>
            </View>
          ) : undefined,
      },
      {
        name: "Library",
        icon: Images,
        onPress: () => {
          navigation.dispatch(DrawerActions.closeDrawer());
          router.push("/library?scope=generated");
          triggerFeature("library");
        },
        badge: <NewBadge featureId="library" />,
      },
    ],
    [
      closeDrawer,
      colors.foreground,
      colors.primary,
      handleNewChat,
      navigation,
      router,
      triggerFeature,
      unreadRunsCount,
    ],
  );
  return (
    <View className="flex-1 bg-background">
      {/* Clean Header: Brainstorm + Gradient */}
      <View className="absolute top-0 w-full z-20 pt-safe">
        <HeaderGradient
          featherOffset={2}
          colors={[colors.background, colors.background, "transparent"]}
          locations={[0.0, 0.35, 1]}
        />
        <View
          className="px-5 flex-row items-center justify-between relative"
          style={{ height }}>
          <View className="flex-row items-center gap-2">
            <Sparkles size={18} color={colors.primary} />
            <ThemedText type="title" className="font-normal">
              iKeen Agent
            </ThemedText>
          </View>
        </View>
      </View>

      <DrawerContentScrollView
        {...props}
        onScrollEndDrag={handleScrollEnd}
        onMomentumScrollEnd={handleScrollEnd}
        scrollEventThrottle={16}
        contentContainerStyle={{
          paddingTop: insetHeight + 8,
          paddingBottom: 120,
        }}
        showsVerticalScrollIndicator={false}
        className="flex-1">
        {/* Nav Items */}
        <View className="px-2 pt-4">
          <DrawerNavSection title="Browse" items={navItems} />
        </View>

        {/* Top 5 Recent Scheduled Updates */}
        {recentRuns.length > 0 && (
          <View className="mb-3">
            <View className="px-3 pt-1 pb-1.5 flex-row items-center justify-between">
              <Text className="text-xs font-semibold uppercase tracking-wider text-text-secondary">
                Recent Updates
              </Text>
              <TouchableOpacity
                activeOpacity={0.7}
                hitSlop={8}
                onPress={() => {
                  Haptics.selectionAsync();
                  closeDrawer();
                  router.push("/scheduled/runs");
                }}>
                <Text
                  style={{ color: colors.primary }}
                  className="text-xs font-medium">
                  See all
                </Text>
              </TouchableOpacity>
            </View>
            <View className="gap-0.5">
              {recentRuns.slice(0, 5).map((run) => (
                <TouchableOpacity
                  key={run.id}
                  activeOpacity={0.7}
                  onPress={() => {
                    Haptics.selectionAsync();
                    closeDrawer();
                    router.push({
                      pathname: "/scheduled/runs/[id]",
                      params: { id: run.id },
                    });
                  }}
                  className="flex-row items-center py-1.5 px-3 rounded-xl gap-2">
                  <View
                    style={{
                      backgroundColor: !run.isRead
                        ? run.status === "failed"
                          ? "#ef4444"
                          : colors.primary
                        : "transparent",
                    }}
                    className="w-1.5 h-1.5 rounded-full"
                  />
                  <Text
                    numberOfLines={1}
                    className={`flex-1 text-sm ${
                      !run.isRead ? "font-semibold text-text" : "font-normal text-text"
                    }`}>
                    {run.title}
                  </Text>
                  <Text className="text-[11px] text-text-secondary">
                    {formatShortRelativeTime(run.createdAt)}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>
        )}

        {/* History Section Header */}
        <View className="px-3 pt-2 pb-1.5 flex-row items-center justify-between">
          <Text className="text-xs font-semibold uppercase tracking-wider text-text-secondary">
            Recent Chats
          </Text>
        </View>
        {/* Conversation List */}
        {isError && conversations.length === 0 ? (
          <View className="py-8 px-4 items-center justify-center gap-3">
            <Text className="text-xs text-text-secondary text-center">
              Unable to load conversation history.
            </Text>
            <TouchableOpacity
              activeOpacity={0.7}
              onPress={() => refetch()}
              className="flex-row items-center gap-1.5 px-3 py-1.5 rounded-lg bg-background-element border border-border active:opacity-80">
              <RefreshCw size={13} color={colors.text} />
              <Text className="text-xs font-medium text-text">Retry</Text>
            </TouchableOpacity>
          </View>
        ) : isLoading && conversations.length === 0 ? (
          <View className="py-8 px-4 w-full">
            <ActivityIndicator size="small" color={colors.textSecondary} />
          </View>
        ) : conversations.length === 0 ? (
          <View className="py-8 px-4 items-center justify-center">
            <Text className="text-xs text-text-secondary text-center">
              No conversations yet. Start a new chat!
            </Text>
          </View>
        ) : (
          <View className="gap-1">
            {conversations.map((item) => (
              <ConversationDrawerItem
                key={item.id}
                conversation={item}
                isActive={activeConversationId === item.id}
                onSelect={handleSelectConversation}
                onLongPress={setSelectedConversation}
              />
            ))}

            {/* Pagination Loading Indicator */}
            {isFetchingNextPage && (
              <View className="py-3 items-center justify-center">
                <ActivityIndicator size="small" color={colors.textSecondary} />
              </View>
            )}

            {/* Pagination Error Retry */}
            {isError && conversations.length > 0 && (
              <TouchableOpacity
                activeOpacity={0.7}
                onPress={() => fetchNextPage()}
                className="py-2.5 items-center justify-center">
                <Text className="text-xs text-primary font-medium">
                  Failed to load more. Tap to retry.
                </Text>
              </TouchableOpacity>
            )}
          </View>
        )}
      </DrawerContentScrollView>
      <View
        style={{
          position: "absolute",
          width: "100%",
          bottom: 0,
          height: insets.bottom + 30,
          zIndex: 50,
        }}>
        <HeaderGradient
          colors={[
            "transparent",
            hex2RGBA(colors.background, 0.75),
            hex2RGBA(colors.background, 0.85),
          ]}
          style={{
            ...StyleSheet.absoluteFill,
          }}
        />
      </View>

      <OptionSheet
        isPresented={selectedConversation !== null}
        onDismiss={() => setSelectedConversation(null)}
        actions={sheetActions}
      />
    </View>
  );
}
