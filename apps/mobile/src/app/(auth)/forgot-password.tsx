import React, { useState } from 'react';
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
import { router, useLocalSearchParams } from 'expo-router';
import * as Haptics from 'expo-haptics';
import {
  ArrowLeft,
  ArrowRight,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  Mail,
  ShieldCheck,
  X,
} from 'lucide-react-native';

import { ThemedText } from '@/components/ui/themed-text';
import { useTheme } from '@/hooks/use-theme';
import { useAuthStore } from '@/lib/auth/auth-store';
import { toast } from '@/lib/toast';

export default function ForgotPasswordScreen() {
  const colors = useTheme();
  const params = useLocalSearchParams<{ email?: string }>();
  const { requestPasswordReset, resetPassword, isLoading, error, clearError } =
    useAuthStore();

  const [step, setStep] = useState<'request' | 'reset'>('request');
  const [email, setEmail] = useState(
    typeof params.email === 'string' ? params.email : '',
  );
  const [code, setCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const handleRequestCode = async () => {
    const trimmedEmail = email.trim().toLowerCase();
    if (!trimmedEmail || !trimmedEmail.includes('@')) {
      toast.error('Please enter a valid email address');
      return;
    }

    try {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
      clearError();
      const res = await requestPasswordReset(trimmedEmail);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      toast.success(res.message || 'Check your email for the 6-digit code');
      setStep('reset');
    } catch (err: any) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      toast.error(err.message || 'Could not send reset code');
    }
  };

  const handleResetPassword = async () => {
    const trimmedEmail = email.trim().toLowerCase();
    const trimmedCode = code.trim();

    if (trimmedCode.length !== 6) {
      toast.error('Please enter the 6-digit reset code');
      return;
    }
    if (newPassword.length < 8) {
      toast.error('Password must be at least 8 characters');
      return;
    }
    if (newPassword !== confirmPassword) {
      toast.error('Passwords do not match');
      return;
    }

    try {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
      clearError();
      await resetPassword({
        email: trimmedEmail,
        code: trimmedCode,
        newPassword,
      });
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      toast.success('Password updated! You can now sign in.');
      router.replace('/(auth)/login');
    } catch (err: any) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      toast.error(err.message || 'Could not reset password');
    }
  };

  const handleBackToLogin = () => {
    Haptics.selectionAsync();
    clearError();
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/(auth)/login');
    }
  };

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      className="flex-1 bg-card">
      {/* Top Drag Indicator & Navigation */}
      <View className="items-center pt-3 pb-2 px-4 relative">
        <Pressable
          onPress={
            step === 'reset' ? () => setStep('request') : handleBackToLogin
          }
          hitSlop={12}
          className="absolute left-4 top-3 w-8 h-8 rounded-full items-center justify-center bg-background-element active:opacity-70">
          <ArrowLeft size={16} color={colors.textSecondary} />
        </Pressable>
        <View className="w-10 h-1.5 rounded-full bg-border" />
        <Pressable
          onPress={() => {
            Haptics.selectionAsync();
            router.dismiss();
          }}
          hitSlop={12}
          className="absolute right-4 top-3 w-8 h-8 rounded-full items-center justify-center bg-background-element active:opacity-70">
          <X size={16} color={colors.textSecondary} />
        </Pressable>
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        className="flex-1 px-6 pt-2 pb-safe">
        {/* Heading */}
        <View className="items-center mt-2 mb-6">
          <View className="w-14 h-14 rounded-2xl bg-primary/10 border border-primary/20 items-center justify-center mb-3">
            {step === 'request' ? (
              <KeyRound size={26} color={colors.primary} />
            ) : (
              <ShieldCheck size={26} color={colors.primary} />
            )}
          </View>
          <ThemedText className="text-2xl font-bold text-text text-center tracking-tight">
            {step === 'request' ? 'Forgot Password' : 'Reset Password'}
          </ThemedText>
          <Text className="text-sm text-text-secondary text-center mt-1 px-4">
            {step === 'request'
              ? 'Enter your account email and we will send you a 6-digit verification code.'
              : `Enter the 6-digit code sent to ${email.trim().toLowerCase()} and choose a new password.`}
          </Text>
        </View>

        {error && (
          <View className="p-3.5 mb-4 rounded-xl bg-red-500/10 border border-red-500/20">
            <Text className="text-xs font-semibold text-red-500 text-center">
              {error}
            </Text>
          </View>
        )}

        {step === 'request' ? (
          <View className="gap-4">
            <View>
              <Text className="text-xs font-semibold uppercase tracking-wider text-text-secondary mb-1.5 ml-1">
                Email Address
              </Text>
              <View className="flex-row items-center h-12 px-3.5 rounded-xl border border-border bg-background-element">
                <Mail size={18} color={colors.textSecondary} />
                <TextInput
                  value={email}
                  onChangeText={setEmail}
                  placeholder="name@example.com"
                  placeholderTextColor={colors.textSecondary}
                  keyboardType="email-address"
                  autoCapitalize="none"
                  autoCorrect={false}
                  className="flex-1 ml-2.5 text-base text-text"
                />
              </View>
            </View>

            <Pressable
              onPress={handleRequestCode}
              disabled={isLoading}
              className={`h-12 rounded-xl flex-row items-center justify-center bg-primary active:opacity-90 mt-2 shadow-sm ${
                isLoading ? 'opacity-70' : 'opacity-100'
              }`}>
              {isLoading ? (
                <ActivityIndicator color="#ffffff" />
              ) : (
                <>
                  <Text className="text-white font-semibold text-base mr-1.5">
                    Send Reset Code
                  </Text>
                  <ArrowRight size={18} color="#ffffff" />
                </>
              )}
            </Pressable>
          </View>
        ) : (
          <View className="gap-4">
            {/* 6-Digit Code */}
            <View>
              <Text className="text-xs font-semibold uppercase tracking-wider text-text-secondary mb-1.5 ml-1">
                6-Digit Code
              </Text>
              <View className="flex-row items-center h-12 px-3.5 rounded-xl border border-border bg-background-element">
                <KeyRound size={18} color={colors.textSecondary} />
                <TextInput
                  value={code}
                  onChangeText={(v) => setCode(v.replace(/[^0-9]/g, '').slice(0, 6))}
                  placeholder="123456"
                  placeholderTextColor={colors.textSecondary}
                  keyboardType="number-pad"
                  maxLength={6}
                  className="flex-1 ml-2.5 text-base font-semibold tracking-[4px] text-text"
                />
              </View>
            </View>

            {/* New Password */}
            <View>
              <Text className="text-xs font-semibold uppercase tracking-wider text-text-secondary mb-1.5 ml-1">
                New Password
              </Text>
              <View className="flex-row items-center h-12 px-3.5 rounded-xl border border-border bg-background-element">
                <Lock size={18} color={colors.textSecondary} />
                <TextInput
                  value={newPassword}
                  onChangeText={setNewPassword}
                  placeholder="At least 8 characters"
                  placeholderTextColor={colors.textSecondary}
                  secureTextEntry={!showPassword}
                  autoCapitalize="none"
                  className="flex-1 ml-2.5 text-base text-text"
                />
                <Pressable
                  onPress={() => setShowPassword(!showPassword)}
                  hitSlop={8}
                  className="p-1">
                  {showPassword ? (
                    <EyeOff size={18} color={colors.textSecondary} />
                  ) : (
                    <Eye size={18} color={colors.textSecondary} />
                  )}
                </Pressable>
              </View>
            </View>

            {/* Confirm Password */}
            <View>
              <Text className="text-xs font-semibold uppercase tracking-wider text-text-secondary mb-1.5 ml-1">
                Confirm Password
              </Text>
              <View className="flex-row items-center h-12 px-3.5 rounded-xl border border-border bg-background-element">
                <Lock size={18} color={colors.textSecondary} />
                <TextInput
                  value={confirmPassword}
                  onChangeText={setConfirmPassword}
                  placeholder="Re-enter new password"
                  placeholderTextColor={colors.textSecondary}
                  secureTextEntry={!showPassword}
                  autoCapitalize="none"
                  className="flex-1 ml-2.5 text-base text-text"
                />
              </View>
            </View>

            <Pressable
              onPress={handleResetPassword}
              disabled={isLoading}
              className={`h-12 rounded-xl flex-row items-center justify-center bg-primary active:opacity-90 mt-2 shadow-sm ${
                isLoading ? 'opacity-70' : 'opacity-100'
              }`}>
              {isLoading ? (
                <ActivityIndicator color="#ffffff" />
              ) : (
                <>
                  <Text className="text-white font-semibold text-base mr-1.5">
                    Reset Password
                  </Text>
                  <ArrowRight size={18} color="#ffffff" />
                </>
              )}
            </Pressable>

            <Pressable
              onPress={handleRequestCode}
              disabled={isLoading}
              className="items-center py-2">
              <Text className="text-xs font-semibold text-primary">
                Didn&apos;t receive a code? Resend
              </Text>
            </Pressable>
          </View>
        )}

        {/* Back to Sign In */}
        <View className="flex-row items-center justify-center mt-6 mb-6 gap-1">
          <Text className="text-sm text-text-secondary">
            Remembered your password?
          </Text>
          <Pressable onPress={handleBackToLogin} hitSlop={6}>
            <Text className="text-sm font-bold text-primary">Sign In</Text>
          </Pressable>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
