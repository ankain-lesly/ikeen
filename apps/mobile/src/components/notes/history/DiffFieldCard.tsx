import { View, Pressable, ScrollView } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { useTheme } from '@/hooks/use-theme';
import { ThemedView } from '@/components/ui/themed-view';
import { ThemedText } from '@/components/ui/themed-text';
import { toast } from '@/lib/toast';
import { useCallback } from 'react';

interface DiffFieldCardProps {
  field: string;
  label: string;
  oldValue: unknown;
  newValue: unknown;
  renderCustom?: (oldVal: unknown, newVal: unknown) => React.ReactNode;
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
  dueAt: 'Due Date',
  repeat: 'Repeat',
  repeatInterval: 'Repeat Interval',
  maxRepeats: 'Max Repeats',
  isCompleted: 'Completed',
  deletedAt: 'Deleted At',
};

function formatValue(val: unknown): string {
  if (val === null || val === undefined) return '—';
  if (typeof val === 'string') return val;
  if (typeof val === 'boolean') return val ? 'Yes' : 'No';
  if (Array.isArray(val)) return val.length > 0 ? `[${val.join(', ')}]` : '[]';
  if (typeof val === 'object') return JSON.stringify(val, null, 2);
  return String(val);
}

export function DiffFieldCard({ field, label, oldValue, newValue, renderCustom }: DiffFieldCardProps) {
  const colors = useTheme();
  const displayLabel = label ?? FIELD_LABELS[field] ?? field;
  const hasOld = oldValue !== null && oldValue !== undefined && oldValue !== '';
  const hasNew = newValue !== null && newValue !== undefined && newValue !== '';

    
  const handleCopy = useCallback(async (text: string) => {
    try {
      await Clipboard.setStringAsync(text);
      toast.success("ID copied to clipboard");
    } catch {
      toast.error("Failed to copy ID");
    }
  }, []);

  if (!hasOld && !hasNew) return null;

  // Use custom renderer if provided
  if (renderCustom) {
    return (
      <ThemedView className="mb-4 bg-card border border-border rounded-xl overflow-hidden">
        <ThemedView className="px-4 py-3 bg-background-element border-b border-border">
          <ThemedText className="text-sm font-medium text-text-secondary">
            {displayLabel}
          </ThemedText>
        </ThemedView>
        <ThemedView className="p-4">{renderCustom(oldValue, newValue)}</ThemedView>
      </ThemedView>
    );
  }

  const oldStr = formatValue(oldValue);
  const newStr = formatValue(newValue);
  const isChanged = oldStr !== newStr;

  return (
    <ThemedView className="mb-4 bg-card border border-border rounded-xl overflow-hidden">
      <ThemedView className="px-4 py-3 bg-background-element border-b border-border">
        <View className="flex-row items-center justify-between">
          <ThemedText className="text-sm font-medium text-text-secondary">
            {displayLabel}
          </ThemedText>
          {isChanged && (
            <Pressable
              onPress={() => handleCopy(oldStr)}
              className="px-2 py-1 rounded bg-primary/10"
              accessibilityLabel={`Copy old ${displayLabel}`}
            >
              <ThemedText className="text-xs font-medium" style={{ color: colors.primary }}>
                Copy old
              </ThemedText>
            </Pressable>
          )}
        </View>
      </ThemedView>

      <ThemedView className="p-4 gap-3">
        {hasOld && (
          <ThemedView
            className="flex-1"
            style={{
              backgroundColor: isChanged
                ? 'rgba(239, 68, 68, 0.08)'
                : 'transparent',
              borderLeftWidth: 3,
              borderLeftColor: isChanged ? '#ef4444' : 'transparent',
              paddingHorizontal: 3,
              paddingVertical: 2,
            }}
          >
            {/* <ThemedText className="text-xs font-medium mb-1" style={{ color: '#ef4444' }}>
              Old Value
            </ThemedText> */}
            <ScrollView horizontal={true} showsHorizontalScrollIndicator={false}>
              <ThemedText className="text-sm font-mono text-text" selectable={true}>
                {oldStr}
              </ThemedText>
            </ScrollView>
          </ThemedView>
        )}

        {hasNew && (
          <ThemedView
            className="flex-1"
            style={{
              backgroundColor: isChanged
                ? 'rgba(32, 198, 89, 0.08)'
                : 'transparent',
              borderLeftWidth: 3,
              borderLeftColor: isChanged ? '#20c659' : 'transparent',
              paddingHorizontal: 3,
              paddingVertical: 2,
            }}
          >
            {/* <ThemedText className="text-xs font-medium mb-1" style={{ color: '#20c659' }}>
              New Value
            </ThemedText> */}
            <ScrollView horizontal={true} showsHorizontalScrollIndicator={false}>
              <ThemedText className="text-sm font-mono text-text" selectable={true}>
                {newStr}
              </ThemedText>
            </ScrollView>
          </ThemedView>
        )}
      </ThemedView>
    </ThemedView>
  );
}