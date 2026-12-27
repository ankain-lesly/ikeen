import React, { useState } from 'react';
import {
  Modal,
  Pressable,
  Text,
  TextInput,
  View,
} from 'react-native';
import * as Haptics from '@/lib/haptics';
import { Lock, X } from 'lucide-react-native';

import { ThemedText } from '@/components/ui/themed-text';
import { useTheme } from '@/hooks/use-theme';
import type { FolderSelect } from '@/lib/types/folders';

export type FolderPinModalMode = 'unlock' | 'set-pin' | 'verify-disable';

export interface FolderPinModalProps<T extends Pick<FolderSelect, 'id' | 'name' | 'color' | 'pinCode' | 'isLocked'> = FolderSelect> {
  visible: boolean;
  folder: T | null;
  mode?: FolderPinModalMode;
  onClose: () => void;
  onSuccess: (folder: T, pin: string) => void;
}

export function FolderPinModal<T extends Pick<FolderSelect, 'id' | 'name' | 'color' | 'pinCode' | 'isLocked'>>({
  visible,
  folder,
  mode = 'unlock',
  onClose,
  onSuccess,
}: FolderPinModalProps<T>) {
  const colors = useTheme();
  const [pin, setPin] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  if (!visible || !folder) return null;

  const isSettingPin = mode === 'set-pin';

  const handleSubmit = () => {
    const trimmed = pin.trim();

    if (isSettingPin) {
      if (trimmed.length < 4) {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
        setErrorMsg('Passcode must be at least 4 digits.');
        return;
      }
    } else {
      const storedPin = folder.pinCode?.trim();
      if (!storedPin || trimmed !== storedPin) {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
        setErrorMsg(
          storedPin
            ? 'Incorrect passcode. Try again.'
            : 'No passcode configured for this folder.',
        );
        return;
      }
    }

    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    setErrorMsg(null);
    setPin('');
    onClose();
    onSuccess(folder, trimmed);
  };

  const handleClose = () => {
    setPin('');
    setErrorMsg(null);
    onClose();
  };

  const subtitle =
    mode === 'set-pin'
      ? 'Set a 4–6 digit passcode to lock this folder.'
      : mode === 'verify-disable'
        ? 'Enter your current passcode to remove folder lock.'
        : 'This folder is protected. Enter passcode to open.';

  const ctaLabel =
    mode === 'set-pin'
      ? 'Lock Folder'
      : mode === 'verify-disable'
        ? 'Remove Lock'
        : 'Unlock';

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={handleClose}>
      <View className="flex-1 justify-center items-center bg-black/60 px-6">
        <View className="w-full max-w-sm rounded-3xl bg-card border border-border p-6 shadow-2xl items-center">
          {/* Close button */}
          <Pressable
            onPress={handleClose}
            hitSlop={8}
            className="absolute top-4 right-4 w-8 h-8 rounded-full items-center justify-center bg-background-element active:opacity-70">
            <X size={16} color={colors.textSecondary} />
          </Pressable>

          {/* Icon */}
          <View
            className="w-16 h-16 rounded-full items-center justify-center mb-4"
            style={{ backgroundColor: `${folder.color}20` }}>
            <Lock size={30} color={folder.color} strokeWidth={2.4} />
          </View>

          {/* Title */}
          <ThemedText className="font-bold text-xl text-center text-text mb-1">
            {folder.name}
          </ThemedText>
          <Text className="text-xs text-text-secondary text-center mb-5">
            {subtitle}
          </Text>

          {/* PIN Input */}
          <TextInput
            value={pin}
            onChangeText={(val) => {
              setErrorMsg(null);
              setPin(val);
            }}
            keyboardType="number-pad"
            maxLength={6}
            secureTextEntry
            autoFocus
            placeholder="••••"
            placeholderTextColor={colors.textSecondary}
            className="w-48 h-12 rounded-xl border border-border bg-background-element text-center font-mono text-2xl text-text tracking-widest mb-2"
          />

          {errorMsg && (
            <Text className="text-xs font-medium text-red-500 mb-3 text-center">
              {errorMsg}
            </Text>
          )}

          {/* Submit Button */}
          <Pressable
            onPress={handleSubmit}
            disabled={!pin.trim()}
            className={`w-full h-12 rounded-xl items-center justify-center bg-primary active:opacity-90 mt-2 ${
              !pin.trim() ? 'opacity-50' : 'opacity-100'
            }`}>
            <Text className="text-white font-semibold text-base">{ctaLabel}</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}
