import React, { useMemo } from "react";
import {
  View,
  TextInput,
  Pressable,
  StyleSheet,
} from "react-native";
import * as Haptics from "expo-haptics";
import { ArrowUp, Square } from "lucide-react-native";
import { useTheme } from "@/hooks/use-theme";
import { ThemeColor } from "@/constants/theme";
import { useKeyboardGradualAnimation } from "@/hooks/use-gradual-animation";
import { useSafeAreaInsets } from "react-native-safe-area-context";

export const ICON_BTN_SIZE = 44;
export const BAR_RADIUS = 14;

interface InputBarProps {
  input: string;
  onChangeText: (text: string) => void;
  onSubmit: () => void;
  isLoading: boolean;
  onStop: () => void;
  placeholder?: string;
}

export function ChatInputBar({
  input,
  onChangeText,
  onSubmit,
  isLoading,
  onStop,
  placeholder = "Ask iKeen or capture a thought...",
}: InputBarProps) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { isVisible } = useKeyboardGradualAnimation();
  const styles = useMemo(() => createStyles(theme), [theme]);

  const canSubmit = input.trim().length > 0 && !isLoading;
  const canInteract = canSubmit || isLoading;
  const bottomPadding = Math.max(insets.bottom, 12) + 12;

  const handleAction = () => {
    if (isLoading) {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      onStop();
    } else if (canSubmit) {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
      onSubmit();
    }
  };

  return (
    <View
      style={[
        styles.wrap,
        { paddingBottom: isVisible ? 8 : bottomPadding },
      ]}>
      <View style={styles.inputWrap}>
        <TextInput
          style={styles.input}
          placeholder={placeholder}
          placeholderTextColor={theme.textSecondary}
          value={input}
          onChangeText={onChangeText}
          multiline
          maxLength={2000}
          editable={!isLoading}
          returnKeyType="send"
          onSubmitEditing={handleAction}
        />
        <View style={styles.iconRow}>
          <View style={styles.spacer} />

          <Pressable
            onPress={handleAction}
            disabled={!canInteract}
            accessibilityRole="button"
            accessibilityLabel={isLoading ? "Stop generating" : "Send message"}
            style={({ pressed }) => [
              styles.sendBtn,
              {
                backgroundColor: canInteract
                  ? theme.primary
                  : theme.backgroundElement,
                borderColor: theme.border,
                opacity: pressed && canInteract ? 0.85 : 1,
              },
            ]}
            hitSlop={8}>
            {isLoading ? (
              <Square size={14} color={theme.foreground} fill={theme.foreground} />
            ) : (
              <ArrowUp
                size={22}
                color={canSubmit ? theme.foreground : theme.textSecondary}
              />
            )}
          </Pressable>
        </View>
      </View>
    </View>
  );
}

const createStyles = (theme: Record<ThemeColor, string>) =>
  StyleSheet.create({
    wrap: {
      borderTopWidth: 1,
      paddingHorizontal: 16,
      paddingTop: 8,
      gap: 12,
    },
    inputWrap: {
      borderRadius: 20,
      borderWidth: 1,
      paddingHorizontal: 12,
      paddingVertical: 8,
      backgroundColor: theme.backgroundElement,
      borderColor: theme.border,
    },
    input: {
      width: "100%",
      minHeight: 44,
      maxHeight: 120,
      color: theme.text,
      fontFamily: "DMSans_400Regular",
      fontSize: 14,
    },
    iconRow: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "flex-end",
      gap: 8,
    },
    spacer: {
      flex: 1,
    },
    sendBtn: {
      width: ICON_BTN_SIZE,
      height: ICON_BTN_SIZE,
      borderRadius: BAR_RADIUS,
      borderWidth: 1,
      alignItems: "center",
      justifyContent: "center",
    },
  });
