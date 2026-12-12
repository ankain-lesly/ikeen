import React, { memo, useCallback, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from 'react-native';
import { router } from 'expo-router';
import Animated, {
  FadeIn,
  FadeInDown,
  ZoomIn,
  useAnimatedStyle,
  withSpring,
} from 'react-native-reanimated';
import {
  Check,
  Mail,
  Send,
  Shield,
  Sparkles,
  X,
} from 'lucide-react-native';
import { FEEDBACK_CATEGORIES, type FeedbackCategory } from '@repo/types';

import { ThemedText } from '@/components/ui/themed-text';
import { useTheme } from '@/hooks/use-theme';
import { submitFeedback } from '@/lib/api/feedback';
import { useAuthStore } from '@/lib/auth/auth-store';
import { Haptics, NotificationFeedbackType } from '@/lib/haptics';
import { toast } from '@/lib/toast';

interface SentimentOption {
  value: number;
  emoji: string;
  label: string;
}

const SENTIMENTS: readonly SentimentOption[] = [
  { value: 1, emoji: '😠', label: 'Terrible' },
  { value: 2, emoji: '😕', label: 'Poor' },
  { value: 3, emoji: '😐', label: 'Okay' },
  { value: 4, emoji: '🙂', label: 'Good' },
  { value: 5, emoji: '🤩', label: 'Love it' },
] as const;

const POSITIVE_TAGS = [
  'Fast & smooth',
  'Love the AI Agent',
  'Clean design',
  'Reliable sync',
  'Great organization',
] as const;

const CONSTRUCTIVE_TAGS = [
  'Bug or crash',
  'Sync issue',
  'Missing feature',
  'Confusing UI',
  'Slow performance',
] as const;

const CATEGORY_LABELS: Record<FeedbackCategory, string> = {
  bug: 'Bug',
  feature: 'Feature',
  ux: 'UX',
  performance: 'Performance',
  other: 'Other',
};

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

interface SentimentButtonProps {
  option: SentimentOption;
  isSelected: boolean;
  onSelect: (value: number) => void;
}

const SentimentButton = memo(function SentimentButton({
  option,
  isSelected,
  onSelect,
}: SentimentButtonProps) {
  const animatedStyle = useAnimatedStyle(() => ({
    transform: [
      {
        scale: withSpring(isSelected ? 1.16 : 1, {
          damping: 14,
          stiffness: 260,
        }),
      },
    ],
  }));

  return (
    <Pressable
      onPress={() => onSelect(option.value)}
      accessibilityRole="button"
      accessibilityLabel={`${option.label} (${option.value} out of 5)`}
      accessibilityState={{ selected: isSelected }}
      className="flex-1 items-center">
      <Animated.View
        style={animatedStyle}
        className={`w-13 h-13 rounded-2xl items-center justify-center border ${
          isSelected
            ? 'bg-primary/15 border-primary shadow-xs'
            : 'bg-background-element border-border/80'
        }`}>
        <Text className="text-2xl">{option.emoji}</Text>
      </Animated.View>
    </Pressable>
  );
});

export default function FeedbackScreen() {
  const colors = useTheme();
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);

  const [rating, setRating] = useState<number | null>(null);
  const [selectedTags, setSelectedTags] = useState<string[]>([]);
  const [category, setCategory] = useState<FeedbackCategory | undefined>(
    undefined,
  );
  const [message, setMessage] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSubmitted, setIsSubmitted] = useState(false);

  const activeSentiment = useMemo(
    () => SENTIMENTS.find((s) => s.value === rating) ?? null,
    [rating],
  );

  const availableTags = useMemo(() => {
    if (rating === null) return [];
    return rating >= 4 ? POSITIVE_TAGS : CONSTRUCTIVE_TAGS;
  }, [rating]);

  const handleClose = useCallback(() => {
    void Haptics.selectionAsync();
    router.back();
  }, []);

  const handleSelectRating = useCallback((value: number) => {
    void Haptics.selectionAsync();
    setRating((prev) => {
      const prevPositive = prev !== null && prev >= 4;
      const nextPositive = value >= 4;
      if (prev !== null && prevPositive !== nextPositive) {
        setSelectedTags([]);
      }
      return value;
    });
  }, []);

  const handleToggleTag = useCallback((tag: string) => {
    void Haptics.selectionAsync();
    setSelectedTags((prev) =>
      prev.includes(tag) ? prev.filter((item) => item !== tag) : [...prev, tag],
    );
  }, []);

  const handleSelectCategory = useCallback((value: FeedbackCategory) => {
    void Haptics.selectionAsync();
    setCategory((prev) => (prev === value ? undefined : value));
  }, []);

  const handleSubmit = useCallback(async () => {
    if (rating === null || isSubmitting) return;

    const trimmedEmail = contactEmail.trim();
    if (!isAuthenticated && trimmedEmail && !EMAIL_REGEX.test(trimmedEmail)) {
      void Haptics.notificationAsync(NotificationFeedbackType.Error);
      toast.error('Invalid email', 'Please enter a valid follow-up email.');
      return;
    }

    setIsSubmitting(true);
    try {
      await submitFeedback({
        rating,
        category,
        tags: selectedTags,
        message: message.trim() || undefined,
        contactEmail: !isAuthenticated ? trimmedEmail || undefined : undefined,
      });

      void Haptics.notificationAsync(NotificationFeedbackType.Success);
      setIsSubmitted(true);
    } catch (err: any) {
      void Haptics.notificationAsync(NotificationFeedbackType.Error);
      toast.error(
        'Could not send feedback',
        err?.message || 'Please try again in a moment.',
      );
    } finally {
      setIsSubmitting(false);
    }
  }, [
    rating,
    isSubmitting,
    contactEmail,
    isAuthenticated,
    category,
    selectedTags,
    message,
  ]);

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      className="flex-1 bg-card">
      {/* Header */}
      <View className="flex-row items-center justify-between px-5 pt-5 pb-3 border-b border-border/60">
        <View className="w-8" />
        <ThemedText className="text-base font-bold text-text">
          Share Feedback
        </ThemedText>
        <Pressable
          onPress={handleClose}
          hitSlop={12}
          accessibilityRole="button"
          accessibilityLabel="Close feedback"
          className="w-8 h-8 rounded-full items-center justify-center bg-background-element active:opacity-70">
          <X size={16} color={colors.textSecondary} />
        </Pressable>
      </View>

      {isSubmitted ? (
        /* Part 3: Celebratory Thank-You State */
        <Animated.View
          entering={FadeIn.duration(260)}
          className="flex-1 items-center justify-center px-8 pb-safe">
          <Animated.View
            entering={ZoomIn.springify().damping(14).stiffness(180)}
            className="w-20 h-20 rounded-3xl bg-primary/15 border border-primary/25 items-center justify-center mb-5 relative">
            <Check size={36} color={colors.primary} strokeWidth={2.6} />
            <View className="absolute -top-2 -right-2 w-7 h-7 rounded-full bg-card border border-border items-center justify-center shadow-xs">
              <Sparkles size={14} color={colors.primary} />
            </View>
          </Animated.View>

          <ThemedText className="text-2xl font-bold text-text text-center tracking-tight">
            Thank you!
          </ThemedText>
          <Text className="text-sm text-text-secondary text-center mt-2 leading-5">
            Your feedback has been received. Every note helps us make iKeen
            faster, smarter, and more enjoyable.
          </Text>

          <Pressable
            onPress={handleClose}
            className="w-full h-12 rounded-xl bg-primary items-center justify-center mt-8 active:opacity-90 shadow-xs">
            <Text className="text-white font-semibold text-base">Done</Text>
          </Pressable>
        </Animated.View>
      ) : (
        <ScrollView
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          className="flex-1 px-5"
          contentContainerClassName="pt-5 pb-12 gap-6">
          {/* Part 1: Expressive 5-Point Sentiment Selector */}
          <View className="items-center">
            <ThemedText className="text-xl font-bold text-text text-center tracking-tight">
              How is iKeen feeling?
            </ThemedText>
            <Text className="text-sm text-text-secondary text-center mt-1">
              Tap a reaction to let us know how we&apos;re doing.
            </Text>

            <View className="flex-row items-center justify-between w-full mt-5 gap-2">
              {SENTIMENTS.map((option) => (
                <SentimentButton
                  key={option.value}
                  option={option}
                  isSelected={rating === option.value}
                  onSelect={handleSelectRating}
                />
              ))}
            </View>

            <View className="h-6 mt-3 justify-center">
              {activeSentiment ? (
                <Animated.Text
                  key={activeSentiment.value}
                  entering={FadeIn.duration(180)}
                  className="text-sm font-semibold text-primary">
                  {activeSentiment.label}
                </Animated.Text>
              ) : (
                <Text className="text-xs text-text-secondary">
                  Select a rating to continue
                </Text>
              )}
            </View>
          </View>

          {/* Part 2: Progressive Details Reveal */}
          {rating !== null && (
            <Animated.View
              entering={FadeInDown.duration(260).springify().damping(18)}
              className="gap-5">
              {/* Contextual Tag Chips */}
              <View className="gap-2.5">
                <Text className="text-xs font-semibold uppercase tracking-wider text-text-secondary ml-0.5">
                  {rating >= 4
                    ? 'What do you love most?'
                    : 'What could be better?'}
                </Text>
                <View className="flex-row flex-wrap gap-2">
                  {availableTags.map((tag) => {
                    const isSelected = selectedTags.includes(tag);
                    return (
                      <Pressable
                        key={tag}
                        onPress={() => handleToggleTag(tag)}
                        className={`px-3.5 py-2 rounded-full border active:opacity-80 ${
                          isSelected
                            ? 'bg-primary/15 border-primary'
                            : 'bg-background-element border-border'
                        }`}>
                        <Text
                          className={`text-xs font-semibold ${
                            isSelected ? 'text-primary' : 'text-text'
                          }`}>
                          {tag}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>

              {/* Category Pill Selector */}
              <View className="gap-2.5">
                <Text className="text-xs font-semibold uppercase tracking-wider text-text-secondary ml-0.5">
                  Category
                </Text>
                <View className="flex-row flex-wrap gap-2">
                  {FEEDBACK_CATEGORIES.map((cat) => {
                    const isSelected = category === cat;
                    return (
                      <Pressable
                        key={cat}
                        onPress={() => handleSelectCategory(cat)}
                        className={`px-3.5 py-1.5 rounded-full border active:opacity-80 ${
                          isSelected
                            ? 'bg-foreground border-foreground'
                            : 'bg-background-element border-border'
                        }`}>
                        <Text
                          className={`text-xs font-semibold ${
                            isSelected
                              ? 'text-background'
                              : 'text-text-secondary'
                          }`}>
                          {CATEGORY_LABELS[cat]}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>

              {/* Multiline Comment */}
              <View className="gap-2">
                <Text className="text-xs font-semibold uppercase tracking-wider text-text-secondary ml-0.5">
                  Details (Optional)
                </Text>
                <TextInput
                  value={message}
                  onChangeText={setMessage}
                  placeholder="Do you have anything to add?"
                  placeholderTextColor={colors.textSecondary}
                  multiline
                  numberOfLines={4}
                  maxLength={2000}
                  textAlignVertical="top"
                  className="min-h-[108px] p-3.5 rounded-xl border border-border bg-background-element text-sm text-text"
                />
              </View>

              {/* Anonymous Notice & Optional Follow-Up Email */}
              {!isAuthenticated && (
                <View className="gap-2.5">
                  <View className="flex-row items-center gap-2 ml-0.5">
                    <Shield size={13} color={colors.textSecondary} />
                    <Text className="text-xs text-text-secondary">
                      Your feedback is anonymous
                    </Text>
                  </View>
                  <View className="flex-row items-center h-12 px-3.5 rounded-xl border border-border bg-background-element">
                    <Mail size={16} color={colors.textSecondary} />
                    <TextInput
                      value={contactEmail}
                      onChangeText={setContactEmail}
                      placeholder="Email for follow-up (optional)"
                      placeholderTextColor={colors.textSecondary}
                      keyboardType="email-address"
                      autoCapitalize="none"
                      autoCorrect={false}
                      maxLength={255}
                      className="flex-1 ml-2.5 text-sm text-text"
                    />
                  </View>
                </View>
              )}

              {/* Primary Submit Button */}
              <Pressable
                onPress={handleSubmit}
                disabled={isSubmitting}
                className={`h-12 rounded-xl flex-row items-center justify-center gap-2 bg-primary active:opacity-90 mt-1 shadow-xs ${
                  isSubmitting ? 'opacity-70' : 'opacity-100'
                }`}>
                {isSubmitting ? (
                  <ActivityIndicator color="#ffffff" />
                ) : (
                  <>
                    <Send size={16} color="#ffffff" />
                    <Text className="text-white font-semibold text-base">
                      Send Feedback
                    </Text>
                  </>
                )}
              </Pressable>
            </Animated.View>
          )}
        </ScrollView>
      )}
    </KeyboardAvoidingView>
  );
}
