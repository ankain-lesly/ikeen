import { ActivityIndicator, FlatList, Pressable, RefreshControl, View } from 'react-native';
import { Stack, router, useLocalSearchParams } from 'expo-router';
import { useHeaderHeight } from 'expo-router/build/react-navigation/elements';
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
import { AppBackgroundSurface } from '@/components/notes/background-canvas';
import { HISTORY_FIELD_LABELS } from '@/components/notes/history/DiffFieldCard';

function buildReadablePreview(item: AuditLog): string | null {
  const keys = Object.keys(item.changes ?? {});
  if (keys.length === 0) return item.details ?? null;
  const labels = keys.slice(0, 3).map((k) => HISTORY_FIELD_LABELS[k] ?? k);
  return `Changed: ${labels.join(', ')}${keys.length > 3 ? ` +${keys.length - 3} more` : ''}`;
}

function HistoryRow({ noteId, item }: { noteId: string; item: AuditLog }) {
  const colors = useTheme();
  const source = getSourceFromAction(item.action);
  const sourceColor = getSourceColor(source);
  const version = item.metadata?.version as number | undefined;
  const createdAt = new Date(item.createdAt);
  const dateLabel =
    createdAt.toDateString() === new Date().toDateString()
      ? 'Today'
      : createdAt.toLocaleDateString([], { month: 'short', day: 'numeric' });
  const timeLabel = createdAt.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  const preview = buildReadablePreview(item);

  return (
    <Pressable
      onPress={() =>
        router.push({ pathname: '/notes/[id]/history/[version]', params: { id: noteId, version: item.id } })
      }
      className="flex-row items-center gap-3 px-4 py-3 bg-background-element border-b border-border active:opacity-70"
    >
      <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: sourceColor }} />
      <View className="flex-1 min-w-0">
        <View className="flex-row items-center gap-2 mb-1">
          <ThemedText className="text-sm font-medium text-text">{formatActionLabel(item.action)}</ThemedText>
          <View className="px-1.5 py-0.5 rounded-full" style={{ backgroundColor: `${sourceColor}20` }}>
            <ThemedText className="text-xs font-medium" style={{ color: sourceColor }}>
              {getSourceLabel(source)}
            </ThemedText>
          </View>
        </View>
        <View className="flex-row items-center gap-2">
          <ThemedText className="text-xs text-text-secondary">
            {dateLabel} at {timeLabel}
          </ThemedText>
          {version !== undefined && (
            <ThemedText className="text-xs font-mono" style={{ color: colors.primary }}>
              {item.resourceType === 'note_block' ? `block v${version}` : `v${version}`}
            </ThemedText>
          )}
        </View>
        {preview && (
          <ThemedText className="text-xs text-text-secondary mt-1" numberOfLines={1}>
            {preview}
          </ThemedText>
        )}
      </View>
      <ThemedText className="text-lg text-text-secondary opacity-50">›</ThemedText>
    </Pressable>
  );
}

export default function NoteHistoryScreen() {
  const colors = useTheme();
  const headerHeight = useHeaderHeight();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data, isLoading, isError, fetchNextPage, hasNextPage, refetch, isRefetching } =
    useNoteLogs(id, {}, true);

  const allLogs = data?.pages.flatMap((p) => p.data) ?? [];

  return (
    <View className="flex-1 pb-safe">
      <Stack.Screen
        options={{
          headerShown: true,
          headerTransparent: true,
          headerStyle: { backgroundColor: 'transparent' },
          title: 'History',
        }}
      />
      <AppBackgroundSurface />
      <View className="flex-1" style={{ paddingTop: headerHeight }}>
        {isLoading ? (
          <ThemedView className="flex-1 items-center justify-center">
            <ActivityIndicator size="large" color={colors.primary} />
          </ThemedView>
        ) : isError ? (
          <ThemedView className="flex-1 items-center justify-center px-6">
            <ThemedText className="text-lg font-medium text-text mb-2">Failed to load history</ThemedText>
            <ThemedText className="text-sm text-text-secondary text-center">Pull down to retry or go back.</ThemedText>
          </ThemedView>
        ) : (
          <FlatList
            data={allLogs}
            keyExtractor={(item) => item.id}
            renderItem={({ item }) => <HistoryRow noteId={id} item={item} />}
            refreshControl={<RefreshControl refreshing={isRefetching} onRefresh={() => refetch()} colors={[colors.primary]} />}
            onEndReached={() => hasNextPage && fetchNextPage()}
            onEndReachedThreshold={0.5}
            ListEmptyComponent={
              <ThemedView className="flex-1 items-center justify-center px-6 py-12">
                <ThemedText className="text-lg font-medium text-text mb-2">No history yet</ThemedText>
                <ThemedText className="text-sm text-text-secondary text-center">
                  Changes to this note will appear here once you make edits.
                </ThemedText>
              </ThemedView>
            }
            contentContainerStyle={{ paddingBottom: 20 }}
          />
        )}
      </View>
    </View>
  );
}
