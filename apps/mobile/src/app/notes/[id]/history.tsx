import {
  ActivityIndicator,
  FlatList,
  Pressable,
  RefreshControl,
  View,
} from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useTheme } from '@/hooks/use-theme';
import type { AuditLog } from '@/lib/api/audit.api';
import {
  useNoteLogs,
  formatActionLabel,
  getSourceFromAction,
  getSourceColor,
  getSourceLabel,
} from '@/lib/api/notes.api';
import { ThemedView } from '@/components/ui/themed-view';
import { ThemedText } from '@/components/ui/themed-text';

const FIELD_SHORT_LABELS: Record<string, string> = {
  title: 'Title',
  content: 'Content',
  tags: 'Tags',
  folderId: 'Folder',
  isPinned: 'Pin',
  isArchived: 'Archive',
  summary: 'Summary',
  type: 'Block type',
  position: 'Position',
  deletedAt: 'Status',
};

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

function buildReadablePreview(item: AuditLog): string | null {
  const changes = item.changes ?? {};
  const keys = Object.keys(changes);
  if (keys.length > 0) {
    const labels = keys
      .slice(0, 3)
      .map((k) => FIELD_SHORT_LABELS[k] ?? k);
    const suffix = keys.length > 3 ? ` +${keys.length - 3} more` : '';
    return `Changed: ${labels.join(', ')}${suffix}`;
  }
  return item.details ?? null;
}

function HistoryRow({ noteId, item }: { noteId: string; item: AuditLog }) {
  const colors = useTheme();
  const actionLabel = formatActionLabel(item.action);
  const source = getSourceFromAction(item.action);
  const sourceColor = getSourceColor(source);
  const sourceLabel = getSourceLabel(source);
  const version = item.metadata?.version as number | undefined;
  const isBlock = item.resourceType === 'note_block';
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
  const preview = buildReadablePreview(item);

  return (
    <Pressable
      onPress={() => {
        router.push({
          pathname: '/notes/[id]/history/[version]',
          params: { id: noteId, version: item.id },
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
              {isBlock ? `block v${version}` : `v${version}`}
            </ThemedText>
          )}
        </View>

        {preview && (
          <ThemedText
            className="text-xs text-text-secondary mt-1"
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

export default function NoteHistoryScreen() {
  const colors = useTheme();
  const { id } = useLocalSearchParams<{ id: string }>();
  const {
    data,
    isLoading,
    isError,
    fetchNextPage,
    hasNextPage,
    refetch,
    isRefetching,
  } = useNoteLogs(id, {}, true);

  const allLogs = data?.pages.flatMap((p) => p.data) ?? [];

  return (
    <View className="flex-1 bg-background py-safe">
      <ThemedView className="flex-row items-center justify-between px-4 py-3 border-b border-border">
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
          renderItem={({ item }) => <HistoryRow noteId={id} item={item} />}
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
