import { useCallback, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, View } from 'react-native';
import { router } from 'expo-router';
import { useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, RotateCcw } from 'lucide-react-native';
import { useTheme } from '@/hooks/use-theme';
import { ThemedView } from '@/components/ui/themed-view';
import { ThemedText } from '@/components/ui/themed-text';
import {
  NOTE_HISTORY_QUERY_KEYS,
  formatActionLabel,
  getSourceColor,
  getSourceFromAction,
  getSourceLabel,
} from '@/lib/api/notes.api';
import type { AuditLog } from '@/lib/api/audit.api';
import {
  applyNoteHistoryRevert,
  isFieldRevertible,
} from '@/lib/queries/note-history-revert';
import { toast } from '@/lib/toast';
import { DiffFieldCard } from './DiffFieldCard';

interface DiffViewProps {
  noteId: string;
  log: AuditLog;
}

function formatTimestamp(dateString: string): string {
  const date = new Date(dateString);
  return date.toLocaleString([], {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function DiffView({ noteId, log }: DiffViewProps) {
  const colors = useTheme();
  const queryClient = useQueryClient();
  const [selectedFields, setSelectedFields] = useState<Set<string>>(new Set());
  const [isApplying, setIsApplying] = useState(false);

  const actionLabel = formatActionLabel(log.action);
  const source = getSourceFromAction(log.action);
  const sourceColor = getSourceColor(source);
  const sourceLabel = getSourceLabel(source);
  const version = log.metadata?.version as number | undefined;
  const isBlock = log.resourceType === 'note_block';

  const changeEntries = useMemo(() => {
    const changes = log.changes ?? {};
    return Object.entries(changes).map(([field, change]) => ({
      field,
      oldValue: change?.old,
      newValue: change?.new,
      canRevert: isFieldRevertible(log.resourceType, field),
    }));
  }, [log]);

  const revertibleFields = useMemo(
    () => changeEntries.filter((e) => e.canRevert).map((e) => e.field),
    [changeEntries],
  );

  const allSelected =
    revertibleFields.length > 0 &&
    revertibleFields.every((f) => selectedFields.has(f));

  const toggleField = useCallback((field: string) => {
    setSelectedFields((prev) => {
      const next = new Set(prev);
      if (next.has(field)) {
        next.delete(field);
      } else {
        next.add(field);
      }
      return next;
    });
  }, []);

  const handleToggleAll = useCallback(() => {
    if (allSelected) {
      setSelectedFields(new Set());
    } else {
      setSelectedFields(new Set(revertibleFields));
    }
  }, [allSelected, revertibleFields]);

  const handleApplyReverts = useCallback(async () => {
    if (selectedFields.size === 0 || isApplying) return;
    setIsApplying(true);
    try {
      const count = await applyNoteHistoryRevert({
        noteId,
        log,
        selectedFields: Array.from(selectedFields),
      });
      await queryClient.invalidateQueries({
        queryKey: NOTE_HISTORY_QUERY_KEYS.all,
      });
      toast.success(
        count === 1 ? 'Reverted 1 change' : `Reverted ${count} changes`,
      );
      router.dismissTo({
        pathname: '/notes/[id]',
        params: { id: noteId },
      });
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : 'Failed to revert changes',
      );
    } finally {
      setIsApplying(false);
    }
  }, [selectedFields, isApplying, noteId, log, queryClient]);

  return (
    <View className="flex-1 bg-background py-safe">
      {/* Header */}
      <ThemedView className="flex-row items-center justify-between px-4 py-3 border-b border-border">
        <View className="flex-row items-center gap-3 flex-1 min-w-0">
          <Pressable
            onPress={() => router.back()}
            className="p-1.5 -ml-1.5 rounded-lg active:opacity-70"
            accessibilityLabel="Back to history"
          >
            <ArrowLeft size={20} color={colors.text} />
          </Pressable>
          <View className="flex-1 min-w-0">
            <View className="flex-row items-center gap-2">
              <ThemedText className="text-base font-semibold text-text">
                {actionLabel}
              </ThemedText>
              <View
                style={{
                  paddingHorizontal: 7,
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
            <ThemedText className="text-xs text-text-secondary mt-0.5">
              {formatTimestamp(log.createdAt)}
              {version !== undefined
                ? ` · ${isBlock ? 'Block ' : ''}v${version}`
                : ''}
            </ThemedText>
          </View>
        </View>

        {revertibleFields.length > 0 && (
          <Pressable
            onPress={handleToggleAll}
            className="px-3 py-1.5 rounded-full active:opacity-75"
            style={{ backgroundColor: `${colors.primary}15` }}
          >
            <ThemedText
              className="text-xs font-semibold"
              style={{ color: colors.primary }}
            >
              {allSelected ? 'Clear' : 'Revert all'}
            </ThemedText>
          </Pressable>
        )}
      </ThemedView>

      {/* Body */}
      {changeEntries.length === 0 ? (
        <ThemedView className="flex-1 items-center justify-center px-6 py-12">
          <ThemedText className="text-lg font-medium text-text mb-2">
            No field changes recorded
          </ThemedText>
          <ThemedText className="text-sm text-text-secondary text-center">
            {log.details ?? 'This event did not record field-level diffs.'}
          </ThemedText>
        </ThemedView>
      ) : (
        <ScrollView
          className="flex-1"
          contentContainerStyle={{
            padding: 16,
            paddingBottom: selectedFields.size > 0 ? 112 : 32,
          }}
          showsVerticalScrollIndicator={false}
        >
          {changeEntries.map(({ field, oldValue, newValue, canRevert }) => (
            <DiffFieldCard
              key={field}
              field={field}
              oldValue={oldValue}
              newValue={newValue}
              canRevert={canRevert}
              isSelectedForRevert={selectedFields.has(field)}
              onToggleRevert={() => toggleField(field)}
            />
          ))}

          {log.details && (
            <ThemedView className="mt-3 pt-3 border-t border-border">
              <ThemedText className="text-xs font-medium text-text-secondary mb-1">
                Summary
              </ThemedText>
              <ThemedText className="text-sm text-text" selectable={true}>
                {log.details}
              </ThemedText>
            </ThemedView>
          )}
        </ScrollView>
      )}

      {/* Sticky Apply Bar */}
      {selectedFields.size > 0 && (
        <ThemedView className="px-4 py-3 border-t border-border bg-card flex-row items-center justify-between gap-3">
          <View className="flex-1">
            <ThemedText className="text-sm font-semibold text-text">
              {selectedFields.size === 1
                ? '1 change selected'
                : `${selectedFields.size} changes selected`}
            </ThemedText>
            <ThemedText className="text-xs text-text-secondary">
              Saves locally and syncs automatically
            </ThemedText>
          </View>
          <Pressable
            onPress={handleApplyReverts}
            disabled={isApplying}
            className="flex-row items-center gap-2 px-4 py-2.5 rounded-xl active:opacity-80"
            style={{
              backgroundColor: colors.primary,
              opacity: isApplying ? 0.7 : 1,
            }}
          >
            {isApplying ? (
              <ActivityIndicator size="small" color={colors.background} />
            ) : (
              <RotateCcw size={15} color={colors.background} />
            )}
            <ThemedText
              className="text-sm font-semibold"
              style={{ color: colors.background }}
            >
              {isApplying
                ? 'Applying...'
                : `Apply ${selectedFields.size}`}
            </ThemedText>
          </Pressable>
        </ThemedView>
      )}
    </View>
  );
}
