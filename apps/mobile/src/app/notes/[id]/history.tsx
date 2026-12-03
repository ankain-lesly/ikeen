import { useMemo } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  RefreshControl,
  View,
} from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useTheme } from '@/hooks/use-theme';
import { useNoteLogs, formatActionLabel, getSourceFromAction, getSourceColor, getSourceLabel } from '@/lib/api/notes.api';
import { ThemedView } from '@/components/ui/themed-view';
import { ThemedText } from '@/components/ui/themed-text';

function DateSectionHeader({ dateLabel }: { dateLabel: string }) {
  const colors = useTheme();
  return (
    <ThemedView
      className="px-4 py-2"
      style={{ backgroundColor: colors.backgroundElement }}
    >
      <ThemedText className="text-xs font-semibold uppercase tracking-wider text-text-secondary">
        {dateLabel}
      </ThemedText>
    </ThemedView>
  );
}

function EmptyHistoryState() {
  return (
    <ThemedView className="flex-1 items-center justify-center px-6 py-12">
      <ThemedText className="text-lg font-medium text-text mb-2">
        No history yet
      </ThemedText>
      <ThemedText className="text-sm text-text-secondary text-center">
        Changes to this note will appear here once you make edits.
      </ThemedText>
    </ThemedView>
  );
}

function HistoryRow({ item }: { item: any }) {
  const colors = useTheme();
  const actionLabel = formatActionLabel(item.action);
  const source = getSourceFromAction(item.action);
  const sourceColor = getSourceColor(source);
  const sourceLabel = getSourceLabel(source);
  const version = item.metadata?.version as number | undefined;
  const createdAt = new Date(item.createdAt);
  const now = new Date();
  const isToday = createdAt.toDateString() === now.toDateString();
  const timeString = createdAt.toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
  });
  const dateString = isToday
    ? 'Today'
    : createdAt.toLocaleDateString([], { month: 'short', day: 'numeric' });

  // Extract first few changes for preview
  const changes = item.changes ?? {};
  const changeKeys = Object.keys(changes);
  const preview = changeKeys.slice(0, 2).map((key) => {
    const change = changes[key];
    const oldVal = change?.old;
    const newVal = change?.new;
    const oldStr = typeof oldVal === 'string' ? oldVal : JSON.stringify(oldVal);
    const newStr = typeof newVal === 'string' ? newVal : JSON.stringify(newVal);
    return `${key}: "${oldStr?.slice(0, 20) ?? ''}" → "${newStr?.slice(0, 20) ?? ''}"`;
  }).join(', ');

  return (
    <Pressable
      onPress={() => {
        // Haptics.impactAsync(ImpactFeedbackStyle.Light);
        router.push({
          pathname: '/notes/[id]/history/[version]',
          params: { id: item.resourceId, version: String(version ?? '') },
        });
      }}
      className="flex-row items-center gap-3 px-4 py-3 bg-background-element border-b border-border active:opacity-70"
    >
      {/* Source indicator dot */}
      <View
        style={{
          width: 10,
          height: 10,
          borderRadius: 5,
          backgroundColor: sourceColor,
        }}
      />

      {/* Action + timestamp */}
      <View className="flex-1 min-w-0">
        <View className="flex-row items-center gap-2 mb-1">
          <ThemedText className="text-sm font-medium text-text">
            {actionLabel}
          </ThemedText>
          <View
            style={{
              paddingHorizontal: 6,
              paddingVertical: 1,
              borderRadius: 9999,
              backgroundColor: `${sourceColor}20`,
            }}
          >
            <ThemedText
              className="text-xs font-medium"
              style={{ color: sourceColor }}
            >
              {sourceLabel}
            </ThemedText>
          </View>
        </View>

        <View className="flex-row items-center gap-2">
          <ThemedText className="text-xs text-text-secondary">
            {dateString} at {timeString}
          </ThemedText>
          {version !== undefined && (
            <ThemedText
              className="text-xs font-mono text-text-secondary"
              style={{ color: colors.primary }}
            >
              v{version}
            </ThemedText>
          )}
        </View>

        {preview && (
          <ThemedText
            className="text-xs text-text-secondary mt-1 truncate"
            numberOfLines={1}
          >
            {preview}
          </ThemedText>
        )}
      </View>

      {/* Chevron */}
      <ThemedText className="text-lg text-text-secondary" style={{ opacity: 0.5 }}>
        ›
      </ThemedText>
    </Pressable>
  );
}

function SectionListWrapper({ data }: { data: any[][] }) {
  const sections = useMemo(() => {
    const grouped: Record<string, any[]> = {};
    data.forEach((page) => {
      page.forEach((item) => {
        const date = new Date(item.createdAt).toDateString();
        const now = new Date().toDateString();
        const yesterday = new Date(Date.now() - 86400000).toDateString();
        let label = date;
        if (date === now) label = 'Today';
        else if (date === yesterday) label = 'Yesterday';
        else label = new Date(item.createdAt).toLocaleDateString([], {
          weekday: 'long',
          month: 'long',
          day: 'numeric',
        });
        if (!grouped[label]) grouped[label] = [];
        grouped[label].push(item);
      });
    });
    return Object.entries(grouped).map(([dateLabel, items]) => ({
      title: dateLabel,
      data: items,
    }));
  }, [data]);

  if (sections.length === 0) return <EmptyHistoryState />;

  return (
    <FlatList
      data={sections}
      keyExtractor={(section) => section.title}
      renderItem={({ item: section }) => (
        <>
          <DateSectionHeader dateLabel={section.title} />
          {section.data.map((log) => (
            <HistoryRow key={log.id} item={log} />
          ))}
        </>
      )}
      ItemSeparatorComponent={() => null}
      ListEmptyComponent={EmptyHistoryState}
    />
  );
}

export default function NoteHistoryScreen() {
  const colors = useTheme();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data, isLoading, isError, fetchNextPage, hasNextPage, refetch, isRefetching } = useNoteLogs(id, {}, true);

  const allLogs = data?.pages.flatMap((p) => p.data) ?? [];

  return (
    <View className="flex-1 bg-background py-safe">
      <ThemedView className="flex-row items-center justify-between px-4 py-3">
        <ThemedText className="text-xl font-semibold text-text">History</ThemedText>
        <Pressable
          onPress={() => router.back()}
          className="p-2"
          accessibilityLabel="Close history"
        >
          <ThemedText className="text-xl text-text">✕</ThemedText>
        </Pressable>
      </ThemedView>

      {isLoading ? (
        <ThemedView className="flex-1 items-center justify-center">
          <ActivityIndicator size="large" color={colors.primary} />
        </ThemedView>
      ) : isError ? (
        <ThemedView className="flex-1 items-center justify-center px-6">
          <ThemedText className="text-lg font-medium text-text mb-2">
            Failed to load history
          </ThemedText>
          <ThemedText className="text-sm text-text-secondary text-center mb-4">
            Pull down to retry or go back.
          </ThemedText>
        </ThemedView>
      ) : (
        <FlatList
          data={allLogs}
          keyExtractor={(item) => item.id}
          renderItem={({ item }) => <HistoryRow item={item} />}
          refreshControl={
            <RefreshControl
              refreshing={isRefetching}
              onRefresh={() => refetch()}
              colors={[colors.primary]}
            />
          }
          onEndReached={() => hasNextPage && fetchNextPage()}
          onEndReachedThreshold={0.5}
          ListEmptyComponent={EmptyHistoryState}
          contentContainerStyle={{ paddingBottom: 20 }}
        />
      )}
    </View>
  );
}