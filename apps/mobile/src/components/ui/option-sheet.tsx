import { useMemo } from "react";
import { View, Text as RNText, TouchableOpacity } from "react-native";
import { BottomSheet, BottomSheetView } from "@expo/ui/community/bottom-sheet";
import { ThemedText } from "@/components/ui/themed-text";
import { useTheme } from "@/hooks/use-theme";

export type SheetAction = {
  label: string;
  icon: React.ReactNode;
  onPress: () => void;
  color?: string;
  visible?: boolean;
  badge?: React.ReactNode;
};

type OptionSheetProps = {
  isPresented: boolean;
  onDismiss: () => void;
  title?: string | React.ReactNode;
  rightHeader?: React.ReactNode;
  actions?: SheetAction[];
  children?: React.ReactNode;
  snapPoints?: ("half" | "full")[];
  showDragIndicator?: boolean;
  matchHTMLContents?: boolean;
};

export function OptionSheet({
  isPresented,
  onDismiss,
  title,
  rightHeader,
  actions = [],
  children,
  snapPoints,
  showDragIndicator = true,
}: OptionSheetProps) {
  const colors = useTheme();

  // Filter out actions that are not visible
  const visibleActions = actions.filter((action) => action.visible !== false);

  const mappedSnapPoints = useMemo(() => {
    if (!snapPoints || snapPoints.length === 0) return undefined;
    return snapPoints.map((sp) => (sp === "half" ? "50%" : "100%"));
  }, [snapPoints]);

  return (
    <BottomSheet
      index={isPresented ? 0 : -1}
      onClose={onDismiss}
      enablePanDownToClose
      enableDynamicSizing={!mappedSnapPoints}
      snapPoints={mappedSnapPoints}
      handleComponent={showDragIndicator ? undefined : null}
      backgroundStyle={{ backgroundColor: colors.background }}>
      <BottomSheetView style={mappedSnapPoints ? { flex: 1 } : undefined}>
        <View
          onStartShouldSetResponder={() => true}
          className={
            mappedSnapPoints
              ? "flex-1 w-full px-4 pb-safe"
              : "w-full px-4 pb-safe"
          }>
          {/* Header */}
          {title ? (
            <View className="flex-row items-start justify-between gap-3 mb-4">
              <View className="flex-1 min-w-0">
                {typeof title === "string" ? (
                  <ThemedText type="default" className="flex-shrink">
                    {title}
                  </ThemedText>
                ) : (
                  title
                )}
              </View>
              {rightHeader}
            </View>
          ) : null}

          {/* Actions or Children */}
          {children ? (
            <View className={mappedSnapPoints ? "flex-1 w-full" : "w-full"}>
              {children}
            </View>
          ) : (
            <View className="w-full gap-1 pb-2">
              {visibleActions.map((action, index) => (
                <TouchableOpacity
                  key={index}
                  className="w-full flex-row items-center p-3 rounded-lg"
                  style={{ gap: 12 }}
                  onPress={action.onPress}
                  activeOpacity={0.7}>
                  {action.icon}
                  <RNText
                    style={{
                      color: action.color ?? colors.text,
                      fontSize: 14,
                    }}>
                    {action.label}
                  </RNText>
                  {action.badge}
                </TouchableOpacity>
              ))}
            </View>
          )}
        </View>
      </BottomSheetView>
    </BottomSheet>
  );
}