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

export const HISTORY_FIELD_LABELS: Record<string, string> = {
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

const TONE = {
  removed: { bg: 'rgba(239, 68, 68, 0.12)', text: '#ef4444' },
  added: { bg: 'rgba(32, 198, 89, 0.12)', text: '#20c659' },
} as const;

type DiffTone = keyof typeof TONE;

function DiffBadge({ text, tone, rounded = 'rounded-lg' }: { text: string; tone?: DiffTone; rounded?: string }) {
  return (
    <View
      className={`px-2.5 py-1 ${rounded}${tone ? '' : ' border border-border'}`}
      style={tone ? { backgroundColor: TONE[tone].bg } : undefined}
    >
      <ThemedText
        className={`text-xs ${tone ? 'font-medium' : 'text-text-secondary'}`}
        style={tone ? { color: TONE[tone].text } : undefined}
      >
        {text}
      </ThemedText>
    </View>
  );
}

function DiffTransition({ oldText, newText }: { oldText: string; newText: string }) {
  return (
    <View className="flex-row items-center flex-wrap gap-2">
      <DiffBadge text={oldText} tone="removed" />
      <ThemedText className="text-xs text-text-secondary">→</ThemedText>
      <DiffBadge text={newText} tone="added" />
    </View>
  );
}

function diffRowStyle(tone?: DiffTone) {
  return tone ? { backgroundColor: TONE[tone].bg, borderLeftWidth: 3, borderLeftColor: TONE[tone].text } : undefined;
}

const isListItem = (val: unknown): val is ListItem =>
  typeof val === 'object' && val !== null && typeof (val as { content?: unknown }).content === 'string';

function extractListItems(val: unknown): ListItem[] | null {
  if (typeof val === 'object' && val !== null && !Array.isArray(val)) {
    const content = (val as { content?: unknown }).content;
    if (Array.isArray(content) && content.every(isListItem)) return content;
  }
  return Array.isArray(val) && val.length > 0 && val.every(isListItem) ? val : null;
}

const isMediaArray = (val: unknown): val is MediaItem[] =>
  Array.isArray(val) &&
  val.length > 0 &&
  val.every((i) => typeof i === 'object' && i !== null && typeof (i as { mediaType?: unknown }).mediaType === 'string');

function formatMediaSummary(items: MediaItem[] | null): string {
  if (!items?.length) return 'No media';
  const counts: Record<string, number> = {};
  for (const item of items) counts[item.mediaType] = (counts[item.mediaType] ?? 0) + 1;
  return Object.entries(counts)
    .map(([type, count]) => `${count} ${type}${count === 1 ? '' : 's'}`)
    .join(', ');
}

function formatScalar(field: string, val: unknown): string {
  if (val === null || val === undefined || val === '') {
    return field === 'deletedAt' ? 'Active' : field === 'folderId' ? 'No folder' : 'Empty';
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
  return String(val);
}

function toCopyableText(field: string, val: unknown): string {
  const list = extractListItems(val);
  if (list) return list.map((i) => `${i.checked ? '[x]' : '[ ]'} ${i.content}`).join('\n');
  if (Array.isArray(val)) return isMediaArray(val) ? formatMediaSummary(val) : val.map(String).join(', ');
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
  const displayLabel = label ?? HISTORY_FIELD_LABELS[field] ?? field;

  const handleCopyOld = useCallback(async () => {
    try {
      await Clipboard.setStringAsync(toCopyableText(field, oldValue));
      toast.success('Copied previous value');
    } catch {
      toast.error('Failed to copy');
    }
  }, [field, oldValue]);

  const body = useMemo(() => {
    // 1. Tags
    if (field === 'tags') {
      const oldTags = Array.isArray(oldValue) ? oldValue.filter((t): t is string => typeof t === 'string') : [];
      const newTags = Array.isArray(newValue) ? newValue.filter((t): t is string => typeof t === 'string') : [];
      const oldSet = new Set(oldTags);
      const newSet = new Set(newTags);
      return (
        <View className="flex-row flex-wrap gap-2">
          {oldTags.filter((t) => !newSet.has(t)).map((t) => (
            <DiffBadge key={`r-${t}`} text={`- #${t}`} tone="removed" rounded="rounded-full" />
          ))}
          {newTags.filter((t) => !oldSet.has(t)).map((t) => (
            <DiffBadge key={`a-${t}`} text={`+ #${t}`} tone="added" rounded="rounded-full" />
          ))}
          {newTags.filter((t) => oldSet.has(t)).map((t) => (
            <DiffBadge key={`k-${t}`} text={`#${t}`} rounded="rounded-full" />
          ))}
        </View>
      );
    }

    // 2. List block content
    const oldList = extractListItems(oldValue);
    const newList = extractListItems(newValue);
    if (oldList || newList) {
      const oldItems = oldList ?? [];
      const newItems = newList ?? [];
      const oldById = new Map(oldItems.map((i) => [i.id, i]));
      const newIds = new Set(newItems.map((i) => i.id));

      return (
        <View className="gap-2">
          {oldItems.filter((i) => !newIds.has(i.id)).map((item) => (
            <View key={`r-${item.id}`} className="px-3 py-2 rounded-lg" style={diffRowStyle('removed')}>
              <ThemedText className="text-sm text-text" style={{ textDecorationLine: 'line-through' }}>
                {item.checked ? '☑' : '☐'} {item.content}
              </ThemedText>
            </View>
          ))}
          {newItems.map((item) => {
            const prev = oldById.get(item.id);
            const changed = prev && (prev.content !== item.content || Boolean(prev.checked) !== Boolean(item.checked));
            const highlight = !prev || changed;
            return (
              <View key={item.id} className="px-3 py-2 rounded-lg" style={diffRowStyle(highlight ? 'added' : undefined)}>
                {changed && (
                  <ThemedText className="text-xs mb-0.5" style={{ color: TONE.removed.text, textDecorationLine: 'line-through' }}>
                    {prev.checked ? '☑' : '☐'} {prev.content}
                  </ThemedText>
                )}
                <ThemedText className={highlight ? 'text-sm text-text' : 'text-sm text-text-secondary'}>
                  {item.checked ? '☑' : '☐'} {item.content}
                </ThemedText>
              </View>
            );
          })}
        </View>
      );
    }

    // 3. Media block summary
    if (isMediaArray(oldValue) || isMediaArray(newValue)) {
      return (
        <DiffTransition
          oldText={formatMediaSummary(isMediaArray(oldValue) ? oldValue : null)}
          newText={formatMediaSummary(isMediaArray(newValue) ? newValue : null)}
        />
      );
    }

    // 4. Multi-line text diff
    if (
      (field === 'content' || field === 'title' || field === 'summary') &&
      (typeof oldValue === 'string' || typeof newValue === 'string')
    ) {
      const oldLines = typeof oldValue === 'string' && oldValue ? oldValue.split('\n') : [];
      const newLines = typeof newValue === 'string' && newValue ? newValue.split('\n') : [];
      const oldSet = new Set(oldLines);
      const newSet = new Set(newLines);
      const rows = [
        ...oldLines.filter((l) => !newSet.has(l)).map((text) => ({ tone: 'removed' as const, text })),
        ...newLines.map((text) => ({ tone: oldSet.has(text) ? undefined : ('added' as const), text })),
      ];
      return (
        <View className="gap-1.5">
          {rows.map((row, idx) => (
            <View key={idx} className="px-2.5 py-1.5 rounded-md" style={diffRowStyle(row.tone)}>
              <ThemedText className={row.tone ? 'text-sm text-text' : 'text-sm text-text-secondary'} selectable>
                {row.tone === 'removed' ? '− ' : row.tone === 'added' ? '+ ' : ''}
                {row.text || ' '}
              </ThemedText>
            </View>
          ))}
        </View>
      );
    }

    // 5. Scalar fallback
    return <DiffTransition oldText={formatScalar(field, oldValue)} newText={formatScalar(field, newValue)} />;
  }, [field, oldValue, newValue]);

  return (
    <ThemedView
      className="mb-3 bg-card rounded-xl overflow-hidden"
      style={{ borderWidth: 1, borderColor: isSelectedForRevert ? colors.primary : colors.border }}
    >
      <ThemedView className="px-3.5 py-2.5 bg-background-element border-b border-border flex-row items-center justify-between gap-2">
        <ThemedText className="text-sm font-semibold text-text">{displayLabel}</ThemedText>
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
              style={{ backgroundColor: isSelectedForRevert ? colors.primary : `${colors.primary}15` }}
              accessibilityRole="button"
              accessibilityState={{ selected: isSelectedForRevert }}
              accessibilityLabel={`${isSelectedForRevert ? 'Cancel revert' : 'Revert'} ${displayLabel}`}
            >
              {isSelectedForRevert ? (
                <Check size={12} color={colors.background} />
              ) : (
                <RotateCcw size={12} color={colors.primary} />
              )}
              <ThemedText
                className="text-xs font-semibold"
                style={{ color: isSelectedForRevert ? colors.background : colors.primary }}
              >
                {isSelectedForRevert ? 'Will revert' : 'Revert'}
              </ThemedText>
            </Pressable>
          )}
        </View>
      </ThemedView>
      <ThemedView className="p-3.5">{body}</ThemedView>
    </ThemedView>
  );
}
