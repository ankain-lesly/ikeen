import React, { useEffect, useState } from "react";
import { View, Text, Pressable, TextInput, ScrollView } from "react-native";
import * as Haptics from "expo-haptics";
import { ChevronLeft, X, Check, ArrowRight } from "lucide-react-native";
import type { ClarifyingQuestion, ClarifyingQuestionOutput } from "@repo/types";
import { OptionSheet } from "@/components/ui/option-sheet";
import { useTheme } from "@/hooks/use-theme";

interface ClarifyingQuestionSheetProps {
  visible: boolean;
  questions: ClarifyingQuestion[];
  onSubmit: (output: ClarifyingQuestionOutput) => void;
  onDismiss: () => void;
}

export function ClarifyingQuestionSheet({
  visible,
  questions,
  onSubmit,
  onDismiss,
}: ClarifyingQuestionSheetProps) {
  const colors = useTheme();
  const [index, setIndex] = useState(0);
  const [answers, setAnswers] = useState<
    Record<string, string | string[] | null>
  >({});
  const [customText, setCustomText] = useState("");

  useEffect(() => {
    if (visible) {
      setIndex(0);
      setAnswers({});
      setCustomText("");
    }
  }, [visible, questions]);

  const current =
    questions.length > 0
      ? questions[Math.min(index, questions.length - 1)]
      : null;

  if (!current) {
    return <OptionSheet isPresented={false} onDismiss={onDismiss} />;
  }

  const total = questions.length;
  const isMulti = Boolean(current.multiSelect);
  const allowCustom = current.allowCustom !== false;
  const skippable = current.skippable !== false;

  const selectedMulti = Array.isArray(answers[current.id])
    ? (answers[current.id] as string[])
    : [];

  const advance = (nextAnswers: Record<string, string | string[] | null>) => {
    setAnswers(nextAnswers);
    setCustomText("");
    if (index + 1 >= total) {
      onSubmit({ answers: nextAnswers });
    } else {
      setIndex(index + 1);
    }
  };

  const handleOptionPress = (option: string) => {
    Haptics.selectionAsync();
    if (!isMulti) {
      advance({ ...answers, [current.id]: option });
      return;
    }

    const exists = selectedMulti.includes(option);
    const updated = exists
      ? selectedMulti.filter((o) => o !== option)
      : [...selectedMulti, option];
    setAnswers({ ...answers, [current.id]: updated });
  };

  const handleSubmitStep = () => {
    Haptics.selectionAsync();
    const trimmed = customText.trim();

    if (isMulti) {
      const combined = trimmed ? [...selectedMulti, trimmed] : selectedMulti;
      advance({
        ...answers,
        [current.id]: combined.length > 0 ? combined : null,
      });
      return;
    }

    if (trimmed) {
      advance({ ...answers, [current.id]: trimmed });
    } else if (skippable) {
      advance({ ...answers, [current.id]: null });
    }
  };

  const handleBack = () => {
    if (index === 0) return;
    Haptics.selectionAsync();
    setCustomText("");
    setIndex(index - 1);
  };

  const canAdvanceWithArrow =
    customText.trim().length > 0 || (isMulti && selectedMulti.length > 0);

  const stepMeta = [
    total > 1 ? `${index + 1} of ${total}` : null,
    isMulti ? "Select multiple" : null,
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <OptionSheet
      isPresented={visible}
      onDismiss={onDismiss}
      showDragIndicator={false}
      snapPoints={["half", "full"]}>
      <ScrollView
        className="flex-1"
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}>
        <View className="flex-1 pt-2 pb-6">
          {/* Header */}
          <View className="flex-row items-start justify-between mb-5">
            <View className="w-10">
              {index > 0 ? (
                <Pressable
                  onPress={handleBack}
                  hitSlop={8}
                  accessibilityRole="button"
                  accessibilityLabel="Previous question"
                  style={{ backgroundColor: colors.backgroundSelected }}
                  className="w-10 h-10 rounded-full items-center justify-center active:opacity-70">
                  <ChevronLeft size={18} color={colors.text} />
                </Pressable>
              ) : null}
            </View>

            <View className="flex-1 items-center px-2">
              <Text
                style={{ color: colors.text }}
                className="text-[17px] font-semibold text-center leading-snug">
                {current.question}
              </Text>
              {stepMeta ? (
                <Text
                  style={{ color: colors.textSecondary }}
                  className="text-xs mt-1">
                  {stepMeta}
                </Text>
              ) : null}
            </View>

            <View className="w-10 items-end">
              <Pressable
                onPress={onDismiss}
                hitSlop={8}
                accessibilityRole="button"
                accessibilityLabel="Close"
                style={{ backgroundColor: colors.backgroundSelected }}
                className="w-10 h-10 rounded-full items-center justify-center active:opacity-70">
                <X size={18} color={colors.text} />
              </Pressable>
            </View>
          </View>

          {/* Options */}
          <View className="gap-2.5">
            {current.options.map((option) => {
              const isSelected = isMulti
                ? selectedMulti.includes(option)
                : answers[current.id] === option;

              return (
                <Pressable
                  key={option}
                  onPress={() => handleOptionPress(option)}
                  style={{ backgroundColor: colors.backgroundSelected }}
                  className="flex-row items-center justify-between px-4 py-4 rounded-2xl active:opacity-80">
                  <Text
                    style={{ color: colors.text }}
                    className="text-[15px] flex-1 pr-3">
                    {option}
                  </Text>
                  {isMulti ? (
                    <View
                      style={{
                        backgroundColor: isSelected ? "#2563EB" : "transparent",
                        borderColor: isSelected ? "#2563EB" : colors.textSecondary,
                      }}
                      className="w-5 h-5 rounded-full border items-center justify-center">
                      {isSelected ? (
                        <Check size={12} color="#fff" strokeWidth={3} />
                      ) : null}
                    </View>
                  ) : null}
                </Pressable>
              );
            })}

            {/* Free-text / Skip / Submit arrow row */}
            {allowCustom ? (
              <View
                style={{ backgroundColor: colors.backgroundSelected }}
                className="flex-row items-center px-4 py-2 rounded-2xl mt-0.5">
                <TextInput
                  value={customText}
                  onChangeText={setCustomText}
                  placeholder="Type your own"
                  placeholderTextColor={colors.textSecondary}
                  style={{ color: colors.text }}
                  className="flex-1 text-[15px] py-2 pr-2"
                  returnKeyType="done"
                  onSubmitEditing={handleSubmitStep}
                />
                {canAdvanceWithArrow ? (
                  <Pressable
                    onPress={handleSubmitStep}
                    hitSlop={6}
                    accessibilityRole="button"
                    accessibilityLabel="Continue"
                    style={{ backgroundColor: "#2563EB" }}
                    className="w-9 h-9 rounded-full items-center justify-center active:opacity-80">
                    <ArrowRight size={17} color="#fff" />
                  </Pressable>
                ) : skippable ? (
                  <Pressable
                    onPress={handleSubmitStep}
                    hitSlop={8}
                    className="px-2 py-1 active:opacity-70">
                    <Text
                      style={{ color: colors.text }}
                      className="text-sm font-medium">
                      Skip
                    </Text>
                  </Pressable>
                ) : null}
              </View>
            ) : isMulti ? (
              <Pressable
                onPress={handleSubmitStep}
                disabled={selectedMulti.length === 0 && !skippable}
                style={{
                  backgroundColor: "#2563EB",
                  opacity: selectedMulti.length === 0 && !skippable ? 0.45 : 1,
                }}
                className="py-3.5 rounded-2xl items-center mt-1 active:opacity-85">
                <Text className="text-white font-semibold text-[15px]">
                  {index + 1 >= total ? "Done" : "Next"}
                </Text>
              </Pressable>
            ) : null}
          </View>
        </View>
      </ScrollView>
    </OptionSheet>
  );
}
