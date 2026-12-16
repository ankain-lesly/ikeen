import { Platform, Pressable, Text, View } from "react-native";
import {
  Host as ComposeHost,
  SegmentedButton,
  SingleChoiceSegmentedButtonRow,
  Text as ComposeText,
} from "@expo/ui/jetpack-compose";
import * as Haptics from "@/lib/haptics";
import { useTheme } from "@/hooks/use-theme";

export interface SegmentedOption<T extends string> {
  key: T;
  label: string;
}

export function NativeSegmentedRow<T extends string>({
  options,
  selected,
  onSelect,
  inactiveContainerColor,
}: {
  options: readonly SegmentedOption<T>[];
  selected: T | null;
  onSelect: (key: T) => void;
  inactiveContainerColor?: string;
}) {
  const colors = useTheme();

  if (Platform.OS === "android") {
    return (
      <ComposeHost matchContents={{ vertical: true }} style={{ width: "100%" }}>
        <SingleChoiceSegmentedButtonRow>
          {options.map((opt) => (
            <SegmentedButton
              key={opt.key}
              selected={selected === opt.key}
              onClick={() => {
                Haptics.selectionAsync();
                onSelect(opt.key);
              }}
              colors={{
                activeContainerColor: colors.backgroundElement,
                activeContentColor: colors.text,
                inactiveContainerColor: inactiveContainerColor ?? colors.card,
                inactiveContentColor: colors.textSecondary,
                activeBorderColor: colors.border,
                inactiveBorderColor: colors.border,
              }}>
              <SegmentedButton.Label>
                <ComposeText>{opt.label}</ComposeText>
              </SegmentedButton.Label>
            </SegmentedButton>
          ))}
        </SingleChoiceSegmentedButtonRow>
      </ComposeHost>
    );
  }

  return (
    <View className="flex-row rounded-xl bg-background-element p-0.5">
      {options.map((opt) => {
        const active = selected === opt.key;
        return (
          <Pressable
            key={opt.key}
            onPress={() => {
              Haptics.selectionAsync();
              onSelect(opt.key);
            }}
            className={`flex-1 items-center py-2 rounded-lg ${
              active ? "bg-card" : ""
            }`}>
            <Text
              className={`text-xs font-medium ${
                active ? "text-text font-semibold" : "text-text-secondary"
              }`}>
              {opt.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}
