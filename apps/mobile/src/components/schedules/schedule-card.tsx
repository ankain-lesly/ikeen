import React, { memo } from "react";
import { View, Text, Pressable } from "react-native";
import * as Haptics from "expo-haptics";
import { Calendar, MoreHorizontal } from "lucide-react-native";
import { useTheme } from "@/hooks/use-theme";

interface ScheduleCardProps {
  title: string;
  subtitle?: string;
  muted?: boolean;
  onPress?: () => void;
  onPressMenu?: () => void;
}

export const ScheduleCard = memo(function ScheduleCard({
  title,
  subtitle,
  muted,
  onPress,
  onPressMenu,
}: ScheduleCardProps) {
  const colors = useTheme();

  return (
    <Pressable
      onPress={() => {
        Haptics.selectionAsync();
        onPress?.();
      }}
      style={{
        backgroundColor: colors.backgroundElement,
        borderColor: colors.border,
      }}
      className="flex-row items-center rounded-2xl border px-4 py-3.5 gap-3.5 active:opacity-80">
      <Calendar
        size={18}
        color={muted ? colors.textSecondary : colors.text}
      />
      <View className="flex-1 min-w-0">
        <Text
          style={{ color: colors.text }}
          numberOfLines={1}
          className="text-[15px] font-medium">
          {title}
        </Text>
        {subtitle ? (
          <Text
            style={{ color: colors.textSecondary }}
            numberOfLines={1}
            className="text-xs mt-0.5">
            {subtitle}
          </Text>
        ) : null}
      </View>
      {onPressMenu ? (
        <Pressable
          onPress={(e) => {
            e.stopPropagation();
            Haptics.selectionAsync();
            onPressMenu();
          }}
          hitSlop={10}
          accessibilityRole="button"
          accessibilityLabel={`Options for ${title}`}
          className="p-1 active:opacity-60">
          <MoreHorizontal size={18} color={colors.textSecondary} />
        </Pressable>
      ) : null}
    </Pressable>
  );
});
