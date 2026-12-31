import React, { memo, useState } from "react";
import { View, Text as RNText, Pressable } from "react-native";
import {
  Host,
  DropdownMenu,
  DropdownMenuItem,
  Text as ComposeText,
  RNHostView,
} from "@expo/ui/jetpack-compose";
import * as Haptics from "expo-haptics";
import { Calendar, MoreHorizontal } from "lucide-react-native";
import { useTheme } from "@/hooks/use-theme";

export interface ScheduleCardMenuItem {
  label: string;
  icon: React.ReactElement;
  color?: string;
  onPress: () => void;
}

interface ScheduleCardProps {
  title: string;
  subtitle?: string;
  muted?: boolean;
  onPress?: () => void;
  menuItems?: ScheduleCardMenuItem[];
}

export const ScheduleCard = memo(function ScheduleCard({
  title,
  subtitle,
  muted,
  onPress,
  menuItems,
}: ScheduleCardProps) {
  const colors = useTheme();
  const [menuOpen, setMenuOpen] = useState(false);

  const hasMenu = Boolean(menuItems && menuItems.length > 0);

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
        <RNText
          style={{ color: colors.text }}
          numberOfLines={1}
          className="text-[15px] font-medium">
          {title}
        </RNText>
        {subtitle ? (
          <RNText
            style={{ color: colors.textSecondary }}
            numberOfLines={1}
            className="text-xs mt-0.5">
            {subtitle}
          </RNText>
        ) : null}
      </View>

      {hasMenu ? (
        !menuOpen ? (
          <Pressable
            onPress={(e) => {
              e.stopPropagation();
              Haptics.selectionAsync();
              setMenuOpen(true);
            }}
            hitSlop={10}
            accessibilityRole="button"
            accessibilityLabel={`Options for ${title}`}
            className="p-1 active:opacity-60">
            <MoreHorizontal size={18} color={colors.textSecondary} />
          </Pressable>
        ) : (
          <Host matchContents colorScheme={colors.colorScheme}>
            <DropdownMenu
              expanded={menuOpen}
              onDismissRequest={() => setMenuOpen(false)}
              color={colors.card}>
              <DropdownMenu.Trigger>
                <RNHostView matchContents>
                  <Pressable
                    onPress={(e) => {
                      e.stopPropagation();
                      setMenuOpen(false);
                    }}
                    className="p-1">
                    <MoreHorizontal size={18} color={colors.textSecondary} />
                  </Pressable>
                </RNHostView>
              </DropdownMenu.Trigger>
              <DropdownMenu.Items>
                {menuItems!.map((item) => (
                  <DropdownMenuItem
                    key={item.label}
                    onClick={() => {
                      setMenuOpen(false);
                      item.onPress();
                    }}>
                    <DropdownMenuItem.LeadingIcon>
                      <RNHostView matchContents>{item.icon}</RNHostView>
                    </DropdownMenuItem.LeadingIcon>
                    <DropdownMenuItem.Text>
                      <ComposeText color={item.color ?? colors.text}>
                        {item.label}
                      </ComposeText>
                    </DropdownMenuItem.Text>
                  </DropdownMenuItem>
                ))}
              </DropdownMenu.Items>
            </DropdownMenu>
          </Host>
        )
      ) : null}
    </Pressable>
  );
});
