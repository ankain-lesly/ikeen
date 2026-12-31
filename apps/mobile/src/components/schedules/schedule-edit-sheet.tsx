import React, { useEffect, useState } from "react";
import { View, Text, TextInput, Pressable, ScrollView } from "react-native";
import {
  Host,
  RNHostView,
  DropdownMenu,
  DropdownMenuItem,
  Text as ComposeText,
} from "@expo/ui/jetpack-compose";
import { DateTimePicker } from "@expo/ui/community/datetime-picker";
import * as Haptics from "expo-haptics";
import { ArrowUp, ChevronDown, X } from "lucide-react-native";
import type { ScheduledJobDTO, ScheduleRecurrence } from "@repo/types";
import { formatTimeOfDay } from "@repo/utils";
import { OptionSheet } from "@/components/ui/option-sheet";
import { useTheme } from "@/hooks/use-theme";

interface ScheduleEditSheetProps {
  visible: boolean;
  job: ScheduledJobDTO | null;
  onClose: () => void;
  /** Sends a natural mutation prompt into chat so the agent updates/pauses/deletes the task. */
  onSubmitPrompt: (prompt: string, job: ScheduledJobDTO) => void;
}

const RECURRENCES: { value: ScheduleRecurrence; label: string }[] = [
  { value: "once", label: "Once" },
  { value: "daily", label: "Daily" },
  { value: "weekly", label: "Weekly" },
  { value: "monthly", label: "Monthly" },
];

export function buildScheduleTogglePrompt(
  title: string,
  action: "pause" | "resume" | "delete",
  jobId?: string,
): string {
  const idSuffix = jobId ? ` (ID: ${jobId})` : "";
  return `Please ${action} my "${title}" scheduled task${idSuffix}.`;
}

function timeStringToDate(hhmm: string): Date {
  const [h, m] = hhmm.split(":").map(Number);
  const d = new Date();
  d.setHours(Number.isFinite(h) ? h : 8, Number.isFinite(m) ? m : 0, 0, 0);
  return d;
}

function dateToTimeString(date: Date): string {
  const h = date.getHours().toString().padStart(2, "0");
  const m = date.getMinutes().toString().padStart(2, "0");
  return `${h}:${m}`;
}

export function ScheduleEditSheet({
  visible,
  job,
  onClose,
  onSubmitPrompt,
}: ScheduleEditSheetProps) {
  const colors = useTheme();

  const [title, setTitle] = useState("");
  const [prompt, setPrompt] = useState("");
  const [recurrence, setRecurrence] = useState<ScheduleRecurrence>("daily");
  const [timeOfDay, setTimeOfDay] = useState("08:00");
  const [runDate, setRunDate] = useState<Date>(new Date());
  const [showRecurrenceMenu, setShowRecurrenceMenu] = useState(false);
  const [showTimePicker, setShowTimePicker] = useState(false);
  const [showDatePicker, setShowDatePicker] = useState(false);

  useEffect(() => {
    if (visible && job) {
      setTitle(job.title);
      setPrompt(job.prompt);
      setRecurrence(job.recurrence);
      setTimeOfDay(job.timeOfDay);
      setRunDate(job.runAt ? new Date(job.runAt) : new Date());
      setShowRecurrenceMenu(false);
      setShowTimePicker(false);
      setShowDatePicker(false);
    }
  }, [visible, job]);

  if (!job) {
    return <OptionSheet isPresented={false} onDismiss={onClose} />;
  }

  const trimmedTitle = title.trim();
  const trimmedPrompt = prompt.trim();
  const titleChanged = trimmedTitle.length > 0 && trimmedTitle !== job.title;
  const promptChanged = trimmedPrompt.length > 0 && trimmedPrompt !== job.prompt;
  const recurrenceChanged = recurrence !== job.recurrence;
  const timeChanged = timeOfDay !== job.timeOfDay;
  const dateChanged =
    recurrence === "once" &&
    runDate.toISOString().slice(0, 10) !== (job.runAt?.slice(0, 10) ?? "");

  const isDirty =
    titleChanged || promptChanged || recurrenceChanged || timeChanged || dateChanged;

  const handleSave = () => {
    if (!isDirty) return;
    Haptics.selectionAsync();

    const parts: string[] = [];
    if (titleChanged) parts.push(`the title to "${trimmedTitle}"`);
    if (recurrenceChanged) parts.push(`the recurrence to ${recurrence}`);
    if (timeChanged) parts.push(`the time to ${formatTimeOfDay(timeOfDay)}`);
    if (dateChanged) {
      parts.push(
        `the date to ${runDate.toLocaleDateString("en-US", {
          month: "short",
          day: "numeric",
          year: "numeric",
        })}`,
      );
    }
    if (promptChanged) parts.push(`the prompt to: "${trimmedPrompt}"`);

    const summary =
      parts.length === 1
        ? parts[0]
        : `${parts.slice(0, -1).join(", ")} and ${parts[parts.length - 1]}`;

    onClose();
    onSubmitPrompt(
      `Update my "${job.title}" scheduled task (ID: ${job.id}) to change ${summary}.`,
      job,
    );
  };

  const isPaused = job.status === "paused";
  const recurrenceLabel =
    RECURRENCES.find((r) => r.value === recurrence)?.label ?? "Daily";
  const whenLabel = runDate.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });

  return (
    <OptionSheet
      isPresented={visible}
      onDismiss={onClose}
      snapPoints={["full"]}>
      <ScrollView
        className="flex-1"
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}>
        <View className="flex-1 pt-1 pb-8 gap-4">
          {/* Header */}
          <View className="flex-row items-center justify-between">
            <Pressable
              onPress={onClose}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel="Close"
              style={{ backgroundColor: colors.backgroundSelected }}
              className="w-10 h-10 rounded-full items-center justify-center active:opacity-70">
              <X size={18} color={colors.text} />
            </Pressable>

            <Text
              style={{ color: colors.text }}
              className="text-base font-semibold">
              Edit
            </Text>

            <Pressable
              onPress={handleSave}
              disabled={!isDirty}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel="Save changes"
              style={{
                backgroundColor: isDirty
                  ? colors.primary
                  : colors.backgroundSelected,
                opacity: isDirty ? 1 : 0.45,
              }}
              className="w-10 h-10 rounded-full items-center justify-center active:opacity-80">
              <ArrowUp
                size={18}
                color={isDirty ? "#fff" : colors.textSecondary}
              />
            </Pressable>
          </View>

          {/* Title */}
          <View className="gap-1.5">
            <Text
              style={{ color: colors.text }}
              className="text-sm font-medium px-1">
              Title
            </Text>
            <TextInput
              value={title}
              onChangeText={setTitle}
              placeholder="Schedule title"
              placeholderTextColor={colors.textSecondary}
              style={{
                backgroundColor: colors.backgroundSelected,
                color: colors.text,
              }}
              className="rounded-2xl px-4 py-3.5 text-[15px]"
            />
          </View>

          {/* Prompt */}
          <View className="gap-1.5">
            <Text
              style={{ color: colors.text }}
              className="text-sm font-medium px-1">
              Prompt
            </Text>
            <TextInput
              value={prompt}
              onChangeText={setPrompt}
              placeholder="What should iKeen run?"
              placeholderTextColor={colors.textSecondary}
              multiline
              textAlignVertical="top"
              style={{
                backgroundColor: colors.backgroundSelected,
                color: colors.text,
                minHeight: 160,
              }}
              className="rounded-2xl px-4 py-3.5 text-[15px] leading-relaxed"
            />
          </View>

          {/* Grouped Recurring / When / Time card */}
          <View
            style={{
              backgroundColor: colors.backgroundElement,
              borderColor: colors.border,
            }}
            className="rounded-2xl border overflow-hidden">
            {/* Recurring row with native DropdownMenu */}
            <View className="flex-row items-center justify-between px-4 py-3.5">
              <Text style={{ color: colors.text }} className="text-[15px]">
                Recurring
              </Text>
              {!showRecurrenceMenu ? (
                <Pressable
                  onPress={() => {
                    Haptics.selectionAsync();
                    setShowRecurrenceMenu(true);
                  }}
                  hitSlop={8}
                  className="flex-row items-center gap-1.5 active:opacity-70">
                  <Text
                    style={{ color: colors.textSecondary }}
                    className="text-[15px]">
                    {recurrenceLabel}
                  </Text>
                  <ChevronDown size={16} color={colors.textSecondary} />
                </Pressable>
              ) : (
                <Host matchContents colorScheme={colors.colorScheme}>
                  <DropdownMenu
                    expanded={showRecurrenceMenu}
                    onDismissRequest={() => setShowRecurrenceMenu(false)}
                    color={colors.card}>
                    <DropdownMenu.Trigger>
                      <RNHostView matchContents>
                        <Pressable
                          onPress={() => setShowRecurrenceMenu(false)}
                          className="flex-row items-center gap-1.5">
                          <Text
                            style={{ color: colors.textSecondary }}
                            className="text-[15px]">
                            {recurrenceLabel}
                          </Text>
                          <ChevronDown size={16} color={colors.textSecondary} />
                        </Pressable>
                      </RNHostView>
                    </DropdownMenu.Trigger>
                    <DropdownMenu.Items>
                      {RECURRENCES.map((item) => (
                        <DropdownMenuItem
                          key={item.value}
                          onClick={() => {
                            Haptics.selectionAsync();
                            setRecurrence(item.value);
                            setShowRecurrenceMenu(false);
                          }}>
                          <DropdownMenuItem.Text>
                            <ComposeText
                              color={
                                recurrence === item.value
                                  ? colors.primary
                                  : colors.text
                              }>
                              {item.label}
                            </ComposeText>
                          </DropdownMenuItem.Text>
                        </DropdownMenuItem>
                      ))}
                    </DropdownMenu.Items>
                  </DropdownMenu>
                </Host>
              )}
            </View>

            {/* When row */}
            <Pressable
              onPress={() => {
                Haptics.selectionAsync();
                setShowDatePicker(true);
              }}
              style={{ borderTopColor: colors.border }}
              className="flex-row items-center justify-between px-4 py-3.5 border-t active:opacity-70">
              <Text style={{ color: colors.text }} className="text-[15px]">
                When
              </Text>
              <View className="flex-row items-center gap-1.5">
                <Text
                  style={{ color: colors.textSecondary }}
                  className="text-[15px]">
                  {whenLabel}
                </Text>
                <ChevronDown size={16} color={colors.textSecondary} />
              </View>
            </Pressable>

            {/* Time row */}
            <Pressable
              onPress={() => {
                Haptics.selectionAsync();
                setShowTimePicker(true);
              }}
              style={{ borderTopColor: colors.border }}
              className="flex-row items-center justify-between px-4 py-3.5 border-t active:opacity-70">
              <Text style={{ color: colors.text }} className="text-[15px]">
                Time
              </Text>
              <View className="flex-row items-center gap-1.5">
                <Text
                  style={{ color: colors.textSecondary }}
                  className="text-[15px]">
                  {formatTimeOfDay(timeOfDay)}
                </Text>
                <ChevronDown size={16} color={colors.textSecondary} />
              </View>
            </Pressable>
          </View>

          {showTimePicker ? (
            <DateTimePicker
              value={timeStringToDate(timeOfDay)}
              mode="time"
              is24Hour={false}
              onValueChange={(_event, selected) => {
                setShowTimePicker(false);
                if (selected) setTimeOfDay(dateToTimeString(selected));
              }}
            />
          ) : null}

          {showDatePicker ? (
            <DateTimePicker
              value={runDate}
              mode="date"
              minimumDate={new Date()}
              onValueChange={(_event, selected) => {
                setShowDatePicker(false);
                if (selected) setRunDate(selected);
              }}
            />
          ) : null}

          {/* Pause / Resume & Delete -> submit natural prompts to chat */}
          <View className="gap-2.5 pt-2">
            <Pressable
              onPress={() => {
                Haptics.selectionAsync();
                onClose();
                onSubmitPrompt(
                  buildScheduleTogglePrompt(
                    job.title,
                    isPaused ? "resume" : "pause",
                    job.id,
                  ),
                  job,
                );
              }}
              style={{ backgroundColor: colors.backgroundSelected }}
              className="py-3.5 rounded-full items-center active:opacity-80">
              <Text
                style={{ color: colors.text }}
                className="text-[15px] font-medium">
                {isPaused ? "Resume" : "Pause"}
              </Text>
            </Pressable>

            <Pressable
              onPress={() => {
                Haptics.notificationAsync(
                  Haptics.NotificationFeedbackType.Warning,
                );
                onClose();
                onSubmitPrompt(
                  buildScheduleTogglePrompt(job.title, "delete", job.id),
                  job,
                );
              }}
              style={{ backgroundColor: "rgba(239,68,68,0.14)" }}
              className="py-3.5 rounded-full items-center active:opacity-80">
              <Text className="text-[15px] font-medium text-red-500">
                Delete
              </Text>
            </Pressable>
          </View>
        </View>
      </ScrollView>
    </OptionSheet>
  );
}
