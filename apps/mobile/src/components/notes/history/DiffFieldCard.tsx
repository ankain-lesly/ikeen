import { useCallback, useMemo } from 'react';
import { Pressable, View } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { Check, Copy, RotateCcw } from 'lucide-react-native';
import type { ListItem, MediaItem } from '@repo/types/notes';
import { useTheme } from '@/hooks/use-theme';
import { ThemedView } from '@/components/ui/themed-view';
import { ThemedText } from '@/components/ui/themed-text';
import { toast } from '@/lib/toast';

export interface DiffFieldCardProps {
  field: string;
  label?: string;
  oldValue: unknown;
  newValue: unknown;
  canRevert?: boolean;
  isSelectedForRevert?: boolean;
  onToggleRevert?: () => void;
}

const FIELD_LABELS: Record<string, string> = {
  title: 'Title',
  content: 'Content',
  isPinned: 'Pinned',
  isArchived: 'Archived',
  folderId: 'Folder',
  tags: 'Tags',
  summary: 'Summary',
  type: 'Block Type',
  position: 'Position',
  deletedAt: 'Status',
};

interface ListBlockPayload {
  listType?: string;
  header?: string;
  footer?: string;
  content: ListItem[];
}

function isListItem(val: unknown): val is ListItem {
  return (
    typeof val === 'object' &&
    val !== null &&
    'content' in val &&
    typeof (val as { content?: unknown }).content === 'string'
  );
}

function extractListPayload(val: unknown): ListBlockPayload | null {
  if (
    typeof val === 'object' &&
    val !== null &&
    !Array.isArray(val) &&
    'content' in val &&
    Array.isArray((val as { content?: unknown }).content)
  ) {
    const obj = val as ListBlockPayload;
    if (obj.content.every(isListItem)) return obj;
  }
  if (Array.isArray(val) && val.length > 0 && val.every(isListItem)) {
    return { content: val };
  }
  return null;
}

function isMediaItemArray(val: unknown): val is MediaItem[] {
  return (
    Array.isArray(val) &&
    val.length > 0 &&
    val.every(
      (item) =>
        typeof item === 'object' &&
        item !== null &&
        'mediaType' in item &&
        typeof (item as { mediaType?: unknown }).mediaType === 'string',
    )
  );
}

function formatMediaSummary(items: MediaItem[] | null): string {
  if (!items || items.length === 0) return 'No media';
  const counts: Record<string, number> = {};
  for (const item of items) {
    counts[item.mediaType] = (counts[item.mediaType] ?? 0) + 1;
  }
  return Object.entries(counts)
    .map(([type, count]) => `${count} ${type}${count === 1 ? '' : 's'}`)
    .join(', ');
}

function formatScalar(field: string, val: unknown): string {
  if (val === null || val === undefined || val === '') {
    if (field === 'deletedAt') return 'Active';
    if (field === 'folderId') return 'No folder';
    return 'Empty';
  }
  if (field === 'isPinned') return val ? 'Pinned' : 'Unpinned';
  if (field === 'isArchived') return val ? 'Archived' : 'Active';
  if (field === 'deletedAt' && typeof val === 'string') {
    const d = new Date(val);
    return Number.isNaN(d.getTime())
      ? 'Deleted'
      : `Deleted (${d.toLocaleDateString([], { month: 'short', day: 'numeric' })})`;
  }
  if (typeof val === 'boolean') return val ? 'Yes' : 'No';
  if (typeof val === 'string') return val;
  if (typeof val === 'number') return String(val);
  return String(val);
}

interface LineDiffRow {
  type: 'removed' | 'added' | 'unchanged';
  text: string;
}

function computeLineDiff(oldText: string, newText: string): LineDiffRow[] {
  const oldLines = oldText ? oldText.split('\n') : [];
  const newLines = newText ? newText.split('\n') : [];
  const newSet = new Set(newLines);
  const oldSet = new Set(oldLines);
  const rows: LineDiffRow[] = [];

  for (const line of oldLines) {
    if (!newSet.has(line)) {
      rows.push({ type: 'removed', text: line });
    }
  }
  for (const line of newLines) {
    if (!oldSet.has(line)) {
      rows.push({ type: 'added', text: line });
    } else {
      rows.push({ type: 'unchanged', text: line });
    }
  }
  return rows;
}

function toCopyableText(field: string, val: unknown): string {
  const list = extractListPayload(val);
  if (list) {
    return list.content
      .map((item) => `${item.checked ? '[x]' : '[ ]'} ${item.content}`)
      .join('\n');
  }
  if (Array.isArray(val)) {
    if (isMediaItemArray(val)) return formatMediaSummary(val);
    return val.map(String).join(', ');
  }
  return formatScalar(field, val);
}

export function DiffFieldCard({
  field,
  label,
  oldValue,
  newValue,
  canRevert = false,
  isSelectedForRevert = false,
  onToggleRevert,
}: DiffFieldCardProps) {
  const colors = useTheme();
  const displayLabel = label ?? FIELD_LABELS[field] ?? field;

  const handleCopyOld = useCallback(async () => {
    try {
      await Clipboard.setStringAsync(toCopyableText(field, oldValue));
      toast.success('Copied previous value');
    } catch {
      toast.error('Failed to copy');
    }
  }, [field, oldValue]);

  const body = useMemo(() => {
    // 1. Tags (string[])
    if (field === 'tags') {
      const oldTags = Array.isArray(oldValue)
        ? oldValue.filter((t): t is string => typeof t === 'string')
        : [];
      const newTags = Array.isArray(newValue)
        ? newValue.filter((t): t is string => typeof t === 'string')
        : [];
      const oldSet = new Set(oldTags);
      const newSet = new Set(newTags);
      const removed = oldTags.filter((t) => !newSet.has(t));
      const added = newTags.filter((t) => !oldSet.has(t));
      const kept = newTags.filter((t) => oldSet.has(t));

      return (
        <View className="flex-row flex-wrap gap-2">
          {removed.map((tag) => (
            <View
              key={`rem-${tag}`}
              className="px-2.5 py-1 rounded-full"
              style={{ backgroundColor: 'rgba(239, 68, 68, 0.14)' }}
            >
              <ThemedText className="text-xs font-medium" style={{ color: '#ef4444' }}>
                - #{tag}
              </ThemedText>
            </View>
          ))}
          {added.map((tag) => (
            <View
              key={`add-${tag}`}
              className="px-2.5 py-1 rounded-full"
              style={{ backgroundColor: 'rgba(32, 198, 89, 0.14)' }}
            >
              <ThemedText className="text-xs font-medium" style={{ color: '#20c659' }}>
                + #{tag}
              </ThemedText>
            </View>
          ))}
          {kept.map((tag) => (
            <View
              key={`kept-${tag}`}
              className="px-2.5 py-1 rounded-full border border-border"
            >
              <ThemedText className="text-xs text-text-secondary">
                #{tag}
              </ThemedText>
            </View>
          ))}
        </View>
      );
    }

    // 2. List block content
    const oldList = extractListPayload(oldValue);
    const newList = extractListPayload(newValue);
    if (oldList || newList) {
      const oldItems = oldList?.content ?? [];
      const newItems = newList?.content ?? [];
      const oldById = new Map(oldItems.map((item) => [item.id, item]));
      const newById = new Map(newItems.map((item) => [item.id, item]));

      const removedItems = oldItems.filter((item) => !newById.has(item.id));
      const renderedNew = newItems.map((item) => {
        const prev = oldById.get(item.id);
        const status = !prev
          ? 'added'
          : prev.content !== item.content || Boolean(prev.checked) !== Boolean(item.checked)
            ? 'changed'
            : 'unchanged';
        return { item, prev, status };
      });

      return (
        <View className="gap-2">
          {removedItems.map((item) => (
            <View
              key={`rem-${item.id}`}
              className="px-3 py-2 rounded-lg"
              style={{
                backgroundColor: 'rgba(239, 68, 68, 0.10)',
                borderLeftWidth: 3,
                borderLeftColor: '#ef4444',
              }}
            >
              <ThemedText className="text-sm text-text" style={{ textDecorationLine: 'line-through' }}>
                {item.checked ? '☑' : '☐'} {item.content}
              </ThemedText>
            </View>
          ))}
          {renderedNew.map(({ item, prev, status }) => (
            <View
              key={item.id}
              className="px-3 py-2 rounded-lg"
              style={
                status === 'added' || status === 'changed'
                  ? {
                      backgroundColor: 'rgba(32, 198, 89, 0.10)',
                      borderLeftWidth: 3,
                      borderLeftColor: '#20c659',
                    }
                  : undefined
              }
            >
              {status === 'changed' && prev && (
                <ThemedText
                  className="text-xs mb-0.5"
                  style={{ color: '#ef4444', textDecorationLine: 'line-through' }}
                >
                  {prev.checked ? '☑' : '☐'} {prev.content}
                </ThemedText>
              )}
              <ThemedText
                className={status === 'unchanged' ? 'text-sm text-text-secondary' : 'text-sm text-text'}
              >
                {item.checked ? '☑' : '☐'} {item.content}
              </ThemedText>
            </View>
          ))}
        </View>
      );
    }

    // 3. Media block content
    if (isMediaItemArray(oldValue) || isMediaItemArray(newValue)) {
      const oldSummary = formatMediaSummary(isMediaItemArray(oldValue) ? oldValue : null);
      const newSummary = formatMediaSummary(isMediaItemArray(newValue) ? newValue : null);
      return (
        <View className="flex-row items-center flex-wrap gap-2">
          <View
            className="px-2.5 py-1 rounded-lg"
            style={{ backgroundColor: 'rgba(239, 68, 68, 0.12)' }}
          >
            <ThemedText className="text-xs font-medium" style={{ color: '#ef4444' }}>
              {oldSummary}
            </ThemedText>
          </View>
          <ThemedText className="text-xs text-text-secondary">→</ThemedText>
          <View
            className="px-2.5 py-1 rounded-lg"
            style={{ backgroundColor: 'rgba(32, 198, 89, 0.12)' }}
          >
            <ThemedText className="text-xs font-medium" style={{ color: '#20c659' }}>
              {newSummary}
            </ThemedText>
          </View>
        </View>
      );
    }

    // 4. Multi-line / text diff
    if (
      (field === 'content' || field === 'title' || field === 'summary') &&
      (typeof oldValue === 'string' || typeof newValue === 'string')
    ) {
      const oldText = typeof oldValue === 'string' ? oldValue : '';
      const newText = typeof newValue === 'string' ? newValue : '';
      const rows = computeLineDiff(oldText, newText);

      return (
        <View className="gap-1.5">
          {rows.map((row, idx) => (
            <View
              key={`${row.type}-${idx}`}
              className="px-2.5 py-1.5 rounded-md"
              style={
                row.type === 'removed'
                  ? {
                      backgroundColor: 'rgba(239, 68, 68, 0.10)',
                      borderLeftWidth: 3,
                      borderLeftColor: '#ef4444',
                    }
                  : row.type === 'added'
                    ? {
                        backgroundColor: 'rgba(32, 198, 89, 0.10)',
                        borderLeftWidth: 3,
                        borderLeftColor: '#20c659',
                      }
                    : undefined
              }
            >
              <ThemedText
                className={
                  row.type === 'unchanged'
                    ? 'text-sm text-text-secondary'
                    : 'text-sm text-text'
                }
                selectable={true}
              >
                {row.type === 'removed' ? '− ' : row.type === 'added' ? '+ ' : ''}
                {row.text || ' '}
              </ThemedText>
            </View>
          ))}
        </View>
      );
    }

    // 5. Compact scalar / boolean / status diff
    return (
      <View className="flex-row items-center flex-wrap gap-2">
        <View
          className="px-2.5 py-1 rounded-lg"
          style={{ backgroundColor: 'rgba(239, 68, 68, 0.12)' }}
        >
          <ThemedText className="text-xs font-medium" style={{ color: '#ef4444' }}>
            {formatScalar(field, oldValue)}
          </ThemedText>
        </View>
        <ThemedText className="text-xs text-text-secondary">→</ThemedText>
        <View
          className="px-2.5 py-1 rounded-lg"
          style={{ backgroundColor: 'rgba(32, 198, 89, 0.12)' }}
        >
          <ThemedText className="text-xs font-medium" style={{ color: '#20c659' }}>
            {formatScalar(field, newValue)}
          </ThemedText>
        </View>
      </View>
    );
  }, [field, oldValue, newValue]);

  return (
    <ThemedView
      className="mb-3 bg-card rounded-xl overflow-hidden"
      style={{
        borderWidth: 1,
        borderColor: isSelectedForRevert ? colors.primary : colors.border,
      }}
    >
      {/* Card Header */}
      <ThemedView className="px-3.5 py-2.5 bg-background-element border-b border-border flex-row items-center justify-between gap-2">
        <ThemedText className="text-sm font-semibold text-text">
          {displayLabel}
        </ThemedText>

        <View className="flex-row items-center gap-2">
          <Pressable
            onPress={handleCopyOld}
            className="p-1.5 rounded-lg active:opacity-70"
            accessibilityLabel={`Copy previous ${displayLabel}`}
          >
            <Copy size={14} color={colors.textSecondary} />
          </Pressable>

          {canRevert && onToggleRevert && (
            <Pressable
              onPress={onToggleRevert}
              className="flex-row items-center gap-1.5 px-2.5 py-1 rounded-full active:opacity-80"
              style={
                isSelectedForRevert
                  ? {
                      backgroundColor: colors.primary,
                    }
                  : {
                      backgroundColor: `${colors.primary}15`,
                    }
              }
              accessibilityRole="button"
              accessibilityState={{ selected: isSelectedForRevert }}
              accessibilityLabel={
                isSelectedForRevert
                  ? `Cancel revert for ${displayLabel}`
                  : `Revert ${displayLabel} to previous value`
              }
            >
              {isSelectedForRevert ? (
                <Check size={12} color={colors.background} />
              ) : (
                <RotateCcw size={12} color={colors.primary} />
              )}
              <ThemedText
                className="text-xs font-semibold"
                style={{
                  color: isSelectedForRevert ? colors.background : colors.primary,
                }}
              >
                {isSelectedForRevert ? 'Will revert' : 'Revert'}
              </ThemedText>
            </Pressable>
          )}
        </View>
      </ThemedView>

      {/* Card Body */}
      <ThemedView className="p-3.5">{body}</ThemedView>
    </ThemedView>
  );
}
