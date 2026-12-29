import { ActivityIndicator, Pressable, View } from 'react-native';
import { Stack, router, useLocalSearchParams } from 'expo-router';
import { useTheme } from '@/hooks/use-theme';
import { useNoteLogEntry } from '@/lib/api/notes.api';
import { ThemedView } from '@/components/ui/themed-view';
import { ThemedText } from '@/components/ui/themed-text';
import { DiffView } from '@/components/notes/history/DiffView';

export default function NoteHistoryVersionScreen() {
  const colors = useTheme();
  const { id, version } = useLocalSearchParams<{
    id: string;
    version: string;
  }>();

  const {
    data: log,
    isLoading,
    isError,
  } = useNoteLogEntry(id, version, true);

  if (isLoading) {
    return (
      <View className="flex-1 pb-safe bg-background">
        <Stack.Screen options={{ headerShown: true, title: 'Version Details' }} />
        <ThemedView className="flex-1 items-center justify-center">
          <ActivityIndicator size="large" color={colors.primary} />
        </ThemedView>
      </View>
    );
  }

  if (isError || !log) {
    return (
      <View className="flex-1 pb-safe bg-background">
        <Stack.Screen options={{ headerShown: true, title: 'Version Details' }} />
        <ThemedView className="flex-1 items-center justify-center px-6">
          <ThemedText className="text-lg font-medium text-text mb-2">
            History entry not found
          </ThemedText>
          <ThemedText className="text-sm text-text-secondary text-center mb-4">
            {isError
              ? 'Failed to load change details.'
              : 'This entry no longer exists in history.'}
          </ThemedText>
          <ThemedView className="flex-row gap-3">
            <Pressable onPress={() => router.back()}>
              <ThemedView className="px-4 py-2 rounded-lg bg-background-element border border-border active:opacity-70">
                <ThemedText className="text-sm text-text">Go back</ThemedText>
              </ThemedView>
            </Pressable>
            <Pressable
              onPress={() =>
                router.replace({
                  pathname: '/notes/[id]/history',
                  params: { id },
                })
              }
            >
              <ThemedView className="px-4 py-2 rounded-lg bg-primary active:opacity-80">
                <ThemedText className="text-sm text-white">
                  View History
                </ThemedText>
              </ThemedView>
            </Pressable>
          </ThemedView>
        </ThemedView>
      </View>
    );
  }

  return <DiffView noteId={id} log={log} />;
}
