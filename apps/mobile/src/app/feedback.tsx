import React, { memo, useCallback, useEffect, useMemo, useState } from 'react';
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
import { Image } from 'expo-image';
import { router } from 'expo-router';
import Animated, {
  FadeIn,
  FadeInDown,
  FadeOutUp,
  LinearTransition,
  useAnimatedStyle,
  withTiming,
} from 'react-native-reanimated';
import {
  ArrowLeft,
  Check,
  Mail,
  Send,
  Shield,
} from 'lucide-react-native';
import {
  FEEDBACK_CATEGORIES,
  FEEDBACK_CATEGORY_LABELS,
  FEEDBACK_CONSTRUCTIVE_TAGS,
  FEEDBACK_POSITIVE_TAGS,
  SentimentOption,
  FEEDBACK_SENTIMENT_EMOJIS as SENTIMENTS,  type FeedbackCategory,
} from '@repo/types';

import { ThemedText } from '@/components/ui/themed-text';
import { useTheme } from '@/hooks/use-theme';
import { submitFeedback } from '@/lib/api/feedback';
import { useAuthStore } from '@/lib/auth/auth-store';
import { Haptics, NotificationFeedbackType } from '@/lib/haptics';
import { markFeatureSeen } from '@/lib/settings/feature-discovery-store';
import { toast } from '@/lib/toast';
 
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
        scale: withTiming(isSelected ? 1.05 : 1, { duration: 140 }),
      },
    ],
  }));

  return (
    <Pressable
      onPress={() => onSelect(option.rating)}
      accessibilityRole="button"
      accessibilityLabel={`${option.label} (${option.rating} out of 5)`}
      accessibilityState={{ selected: isSelected }}
      className="flex-1 items-center">
      <Animated.View
        style={animatedStyle}
        className={`w-13 h-13 rounded-2xl items-center justify-center border ${
          isSelected
            ? 'bg-background-element border-foreground/50'
            : 'bg-background-element/50 border-border/70 opacity-65'
        }`}>
        <Text className="text-2xl">{option.emoji}</Text>
      </Animated.View>
    </Pressable>
  );
});

export default function FeedbackScreen() {
  const colors = useTheme();
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);

  useEffect(() => {
    markFeatureSeen('feedback');
  }, []);

  const [rating, setRating] = useState<number | null>(null);
  const [selectedTags, setSelectedTags] = useState<string[]>([]);
  const [category, setCategory] = useState<FeedbackCategory | undefined>(
    undefined,
  );
  const [message, setMessage] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [hasOptedIn, setHasOptedIn] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSubmitted, setIsSubmitted] = useState(false);

  const activeSentiment = useMemo(
    () => SENTIMENTS.find((s) => s.rating === rating) ?? null,
    [rating],
  );

  const availableTags = useMemo(() => {
    if (rating === null) return [];
    return rating >= 4 ? FEEDBACK_POSITIVE_TAGS : FEEDBACK_CONSTRUCTIVE_TAGS;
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
      className="flex-1 bg-background">
      {/* Header */}
      <View className="pt-safe border-b border-border/60 bg-background">
        <View className="flex-row items-center justify-between px-4 h-13">
          <Pressable
            onPress={handleClose}
            hitSlop={12}
            accessibilityRole="button"
            accessibilityLabel="Go back"
            className="w-9 h-9 rounded-full items-center justify-center active:opacity-70">
            <ArrowLeft size={20} color={colors.text} />
          </Pressable>
          <ThemedText className="text-base font-semibold text-text">
            Share Feedback
          </ThemedText>
          <View className="w-9" />
        </View>
      </View>

      {isSubmitted ? (
        /* Thank-You State */
        <Animated.View
          key="submitted"
          entering={FadeInDown.duration(240)}
          className="flex-1 items-center justify-center px-8 pb-safe">
          <View className="w-16 h-16 rounded-2xl bg-primary/10 border border-primary/20 items-center justify-center mb-5">
            <Check size={30} color={colors.primary} strokeWidth={2.5} />
          </View>

          <ThemedText className="text-2xl font-bold text-text text-center tracking-tight">
            Thank you
          </ThemedText>
          <Text className="text-sm text-text-secondary text-center mt-2 leading-5">
            Your feedback has been received. Every note helps us make iKeen
            faster, cleaner, and more useful.
          </Text>

          <Pressable
            onPress={handleClose}
            className="w-full h-12 rounded-xl bg-primary items-center justify-center mt-8 active:opacity-90">
            <Text className="text-white font-semibold text-base">Done</Text>
          </Pressable>
        </Animated.View>
      ) : !hasOptedIn ? (
        /* Optional Opt-In Intro */
        <Animated.View
          key="starter"
          entering={FadeInDown.duration(220)}
          exiting={FadeOutUp.duration(160)}
          className="flex-1 items-center justify-center px-8 pb-safe">
          <View
            className="w-full max-w-[260px] aspect-[4/3] rounded-3xl overflow-hidden border border-border/60 bg-card mb-6"
            style={{ borderCurve: 'continuous' }}>
            <Image
              source={require('@/assets/images/feedback-starter.jpg')}
              contentFit="cover"
              style={{ width: '100%', height: '100%' }}
              accessibilityLabel="Share feedback illustration"
            />
          </View>

          <ThemedText className="text-2xl font-bold text-text text-center tracking-tight">
            Help us improve iKeen
          </ThemedText>
          <Text className="text-sm text-text-secondary text-center mt-2.5 leading-5 max-w-[300px]">
            Share a quick rating, report a bug, or suggest a feature. It&apos;s
            completely optional and takes less than a minute.
          </Text>

          <View className="w-full gap-2.5 mt-8">
            <Pressable
              onPress={() => {
                void Haptics.selectionAsync();
                setHasOptedIn(true);
              }}
              className="w-full h-12 rounded-2xl bg-primary items-center justify-center active:opacity-90"
              style={{ borderCurve: 'continuous' }}>
              <Text className="text-white font-semibold text-base">
                Start Feedback
              </Text>
            </Pressable>
            <Pressable
              onPress={handleClose}
              className="w-full h-11 rounded-2xl items-center justify-center active:opacity-70">
              <Text className="text-sm font-medium text-text-secondary">
                Not now
              </Text>
            </Pressable>
          </View>
        </Animated.View>
      ) : (
        <Animated.View
          key="stream"
          entering={FadeInDown.duration(240)}
          className="flex-1">
          <ScrollView
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            className="flex-1 px-5"
            contentContainerClassName="pt-6 pb-12 gap-6">
            {/* Part 1: 5-Point Sentiment Selector */}
            <Animated.View
              layout={LinearTransition.duration(200)}
              className="items-center">
              <ThemedText className="text-xl font-bold text-text text-center tracking-tight">
                How is iKeen feeling?
              </ThemedText>
              <Text className="text-sm text-text-secondary text-center mt-1">
                Tap a reaction to let us know how we&apos;re doing.
              </Text>

              <View className="flex-row items-center justify-between w-full mt-5 gap-2">
                {SENTIMENTS.map((option) => (
                  <SentimentButton
                    key={option.rating}
                    option={option}
                    isSelected={rating === option.rating}
                    onSelect={handleSelectRating}
                  />
                ))}
              </View>

              <View className="h-6 mt-3 justify-center">
                {activeSentiment ? (
                  <Animated.Text
                    key={activeSentiment.rating}
                    entering={FadeIn.duration(150)}
                    className="text-sm font-medium text-text">
                    {activeSentiment.label}
                  </Animated.Text>
                ) : (
                  <Text className="text-xs text-text-secondary">
                    Select a rating to continue
                  </Text>
                )}
              </View>
            </Animated.View>

            {/* Part 2: Progressive Details Reveal */}
            {rating !== null && (
              <Animated.View
                entering={FadeInDown.duration(220)}
                layout={LinearTransition.duration(200)}
                className="gap-5">
                {/* Contextual Tag Chips */}
                <Animated.View
                  entering={FadeInDown.duration(200).delay(40)}
                  className="gap-2.5">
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
                              ? 'bg-foreground border-foreground'
                              : 'bg-background-element border-border'
                          }`}>
                          <Text
                            className={`text-xs font-medium ${
                              isSelected ? 'text-background' : 'text-text'
                            }`}>
                            {tag}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                </Animated.View>

                {/* Category Pill Selector */}
                <Animated.View
                  entering={FadeInDown.duration(200).delay(80)}
                  className="gap-2.5">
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
                            className={`text-xs font-medium ${
                              isSelected
                                ? 'text-background'
                                : 'text-text-secondary'
                            }`}>
                            {FEEDBACK_CATEGORY_LABELS[cat]}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                </Animated.View>

                {/* Multiline Comment */}
                <Animated.View
                  entering={FadeInDown.duration(200).delay(120)}
                  className="gap-2">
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
                </Animated.View>

                {/* Anonymous Notice & Optional Follow-Up Email */}
                {!isAuthenticated && (
                  <Animated.View
                    entering={FadeInDown.duration(200).delay(150)}
                    className="gap-2.5">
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
                  </Animated.View>
                )}

                {/* Primary Submit Button */}
                <Animated.View entering={FadeInDown.duration(200).delay(180)}>
                  <Pressable
                    onPress={handleSubmit}
                    disabled={isSubmitting}
                    className={`h-12 rounded-2xl flex-row items-center justify-center gap-2 bg-primary active:opacity-90 mt-1 shadow-xs ${
                      isSubmitting ? 'opacity-70' : 'opacity-100'
                    }`}
                    style={{ borderCurve: 'continuous' }}>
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
              </Animated.View>
            )}
          </ScrollView>
        </Animated.View>
      )}
    </KeyboardAvoidingView>
  );
}
