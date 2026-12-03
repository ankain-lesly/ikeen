import { View, ScrollView } from 'react-native';
import { useMemo } from 'react';
import { ThemedView } from '@/components/ui/themed-view';
import { ThemedText } from '@/components/ui/themed-text';
import { formatActionLabel, getSourceFromAction, getSourceColor, getSourceLabel } from '@/lib/api/notes.api';
import { DiffFieldCard } from './DiffFieldCard';
import { AuditLog } from '@/lib/api/audit.api';

interface DiffViewProps {
  log: AuditLog;
}

function formatTimestamp(dateString: string): string {
  const date = new Date(dateString);
  return date.toLocaleString([], {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function DiffView({ log }: DiffViewProps) {
  const actionLabel = formatActionLabel(log.action);
  const source = getSourceFromAction(log.action);
  const sourceColor = getSourceColor(source);
  const sourceLabel = getSourceLabel(source);
  const version = log.metadata?.version as number | undefined;
  const changes = useMemo(() => log.changes ?? {}, [log]);

  const changeEntries = useMemo(() => {
    return Object.entries(changes).map(([field, change]) => ({
      field,
      oldValue: change?.old,
      newValue: change?.new,
    }));
  }, [changes]);

  if (changeEntries.length === 0) {
    return (
      <ThemedView className="flex-1 items-center justify-center px-6 py-12">
        <ThemedText className="text-lg font-medium text-text mb-2">
          No changes recorded
        </ThemedText>
        <ThemedText className="text-sm text-text-secondary text-center">
          This version has no field-level changes tracked.
        </ThemedText>
      </ThemedView>
    );
  }

  return (
    <View className="flex-1 bg-background py-safe">
      {/* Header */}
      <ThemedView className="flex-row items-center justify-between px-4 py-3 border-b border-border">
        <View className="flex-row items-center gap-2">
          <ThemedText className="text-xl font-semibold text-text">
            v{version ?? '?'}
          </ThemedText>
          <View
            style={{
              paddingHorizontal: 8,
              paddingVertical: 2,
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
        <ThemedText className="text-sm font-medium" style={{ color: sourceColor }}>
          {actionLabel}
        </ThemedText>
      </ThemedView>

      {/* Timestamp */}
      <ThemedView className="px-4 py-3 bg-background-element border-b border-border">
        <ThemedText className="text-sm text-text-secondary">
          {formatTimestamp(log.createdAt)}
        </ThemedText>
      </ThemedView>

      {/* Diff fields */}
      <ScrollView
        className="flex-1"
        contentContainerStyle={{ padding: 16, paddingBottom: 40 }}
        showsVerticalScrollIndicator={false}
      >
        {changeEntries.map(({ field, oldValue, newValue }) => (
          <DiffFieldCard
            key={field}
            field={field}
            label={field}
            oldValue={oldValue}
            newValue={newValue}
          />
        ))}

        {/* Details section */}
        {log.details && (
          <ThemedView className="mt-6 pt-4 border-t border-border">
            <ThemedText className="text-sm font-medium text-text-secondary mb-2">
              Details
            </ThemedText>
            <ThemedText className="text-sm text-text" selectable={true}>
              {log.details}
            </ThemedText>
          </ThemedView>
        )}

        {/* Metadata (for debugging) */}
        {log.metadata && Object.keys(log.metadata).length > 0 && (
          <ThemedView className="mt-6 pt-4 border-t border-border">
            <ThemedText className="text-sm font-medium text-text-secondary mb-2">
              Metadata
            </ThemedText>
            <ThemedText className="text-xs font-mono text-text-secondary" selectable={true}>
              {JSON.stringify(log.metadata, null, 2)}
            </ThemedText>
          </ThemedView>
        )}
      </ScrollView>
    </View>
  );
}