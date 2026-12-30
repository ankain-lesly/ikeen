import React, { useEffect, useState } from "react";
import { View, Text, TextInput, Pressable, ScrollView } from "react-native";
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
): string {
  return `Please ${action} "${title}" task for me.`;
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
  const [showTimePicker, setShowTimePicker] = useState(false);
  const [showDatePicker, setShowDatePicker] = useState(false);

  useEffect(() => {
    if (visible && job) {
      setTitle(job.title);
      setPrompt(job.prompt);
      setRecurrence(job.recurrence);
      setTimeOfDay(job.timeOfDay);
      setRunDate(job.runAt ? new Date(job.runAt) : new Date());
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
    onSubmitPrompt(`Update my "${job.title}" task to change ${summary}.`, job);
  };

  const isPaused = job.status === "paused";
  const whenLabel = runDate.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });

  return (
    <OptionSheet isPresented={visible} onDismiss={onClose}>
      <View className="pb-2">
        {/* Header */}
        <View className="flex-row items-center justify-between mb-4">
          <Pressable
            onPress={onClose}
            hitSlop={8}
            style={{ backgroundColor: colors.backgroundElement }}
            className="w-9 h-9 rounded-full items-center justify-center active:opacity-70">
            <X size={18} color={colors.text} />
          </Pressable>

          <Text style={{ color: colors.text }} className="text-base font-semibold">
            Edit
          </Text>

          <Pressable
            onPress={handleSave}
            disabled={!isDirty}
            hitSlop={8}
            style={{
              backgroundColor: isDirty ? colors.primary : colors.backgroundElement,
              opacity: isDirty ? 1 : 0.45,
            }}
            className="w-9 h-9 rounded-full items-center justify-center active:opacity-80">
            <ArrowUp size={18} color={isDirty ? "#fff" : colors.textSecondary} />
          </Pressable>
        </View>

        <ScrollView
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          style={{ maxHeight: 460 }}
          contentContainerStyle={{ gap: 14, paddingBottom: 8 }}>
          {/* Title */}
          <View className="gap-1.5">
            <Text
              style={{ color: colors.textSecondary }}
              className="text-xs font-medium px-1">
              Title
            </Text>
            <TextInput
              value={title}
              onChangeText={setTitle}
              placeholder="Schedule title"
              placeholderTextColor={colors.textSecondary}
              style={{
                backgroundColor: colors.backgroundElement,
                color: colors.text,
              }}
              className="rounded-2xl px-4 py-3 text-[15px]"
            />
          </View>

          {/* Prompt */}
          <View className="gap-1.5">
            <Text
              style={{ color: colors.textSecondary }}
              className="text-xs font-medium px-1">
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
                backgroundColor: colors.backgroundElement,
                color: colors.text,
                minHeight: 96,
              }}
              className="rounded-2xl px-4 py-3 text-[15px] leading-relaxed"
            />
          </View>

          {/* Grouped Recurrence / When / Time card */}
          <View
            style={{
              backgroundColor: colors.backgroundElement,
              borderColor: colors.border,
            }}
            className="rounded-2xl border overflow-hidden">
            <View className="px-4 py-3 gap-2">
              <Text style={{ color: colors.text }} className="text-[15px]">
                Recurring
              </Text>
              <View className="flex-row gap-1.5">
                {RECURRENCES.map((item) => {
                  const active = recurrence === item.value;
                  return (
                    <Pressable
                      key={item.value}
                      onPress={() => {
                        Haptics.selectionAsync();
                        setRecurrence(item.value);
                      }}
                      style={{
                        backgroundColor: active
                          ? colors.primary
                          : colors.backgroundSelected,
                      }}
                      className="flex-1 py-2 rounded-xl items-center active:opacity-80">
                      <Text
                        style={{ color: active ? "#fff" : colors.text }}
                        className="text-xs font-medium">
                        {item.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            {recurrence === "once" ? (
              <Pressable
                onPress={() => setShowDatePicker(true)}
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
            ) : null}

            <Pressable
              onPress={() => setShowTimePicker(true)}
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
          <View className="gap-2.5 pt-1">
            <Pressable
              onPress={() => {
                Haptics.selectionAsync();
                onClose();
                onSubmitPrompt(
                  buildScheduleTogglePrompt(job.title, isPaused ? "resume" : "pause"),
                  job,
                );
              }}
              style={{ backgroundColor: colors.backgroundElement }}
              className="py-3.5 rounded-2xl items-center active:opacity-80">
              <Text
                style={{ color: colors.text }}
                className="text-[15px] font-medium">
                {isPaused ? "Resume" : "Pause"}
              </Text>
            </Pressable>

            <Pressable
              onPress={() => {
                Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
                onClose();
                onSubmitPrompt(buildScheduleTogglePrompt(job.title, "delete"), job);
              }}
              style={{ backgroundColor: "rgba(239,68,68,0.12)" }}
              className="py-3.5 rounded-2xl items-center active:opacity-80">
              <Text className="text-[15px] font-medium text-red-500">Delete</Text>
            </Pressable>
          </View>
        </ScrollView>
      </View>
    </OptionSheet>
  );
}
