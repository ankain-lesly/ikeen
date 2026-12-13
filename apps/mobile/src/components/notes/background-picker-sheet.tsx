import { useState } from "react";
import {
  ActivityIndicator,
  Image,
  Pressable,
  Text,
  View,
  useColorScheme,
} from "react-native";
import { Ban, Check, ImagePlus, RotateCcw } from "lucide-react-native";
import {
  BACKGROUND_OPACITY_LEVELS,
  BACKGROUND_PRESETS,
  type BackgroundSettings,
} from "@repo/types";
import { OptionSheet } from "@/components/ui/option-sheet";
import { useTheme } from "@/hooks/use-theme";
import * as Haptics from "@/lib/haptics";
import { pickImagesFromLibrary } from "@/lib/media/pickers";
import {
  enqueueMediaUpload,
  processMediaUploadQueue,
} from "@/lib/media/upload-service";
import { toast } from "@/lib/toast";

export interface BackgroundPickerSheetProps {
  isPresented: boolean;
  onDismiss: () => void;
  mode: "app" | "note";
  targetId: string;
  value: BackgroundSettings | null | undefined;
  onChange: (next: BackgroundSettings | null) => Promise<void> | void;
}

export function BackgroundPickerSheet({
  isPresented,
  onDismiss,
  mode,
  targetId,
  value,
  onChange,
}: BackgroundPickerSheetProps) {
  const colors = useTheme();
  const isDark = useColorScheme() === "dark";
  const [isPicking, setIsPicking] = useState(false);

  const currentOpacity = value?.opacity ?? 0.55;
  const previewUri =
    value?.type === "image" ? value.localUri || value.value || null : null;

  const handleSelect = async (next: BackgroundSettings | null) => {
    Haptics.selectionAsync();
    await onChange(next);
  };

  const handlePickCustomImage = async () => {
    try {
      setIsPicking(true);
      const picked = await pickImagesFromLibrary({ allowsMultiple: false });
      const first = picked[0];
      if (!first?.localUri) return;

      await handleSelect({
        type: "image",
        localUri: first.localUri,
        opacity: currentOpacity,
      });

      await enqueueMediaUpload({
        id: first.id,
        entity: mode === "note" ? "note_background" : "user_background",
        entityId: targetId,
        localUri: first.localUri,
      });
      void processMediaUploadQueue();
    } catch {
      toast.error("Could not pick background image");
    } finally {
      setIsPicking(false);
    }
  };

  const isInherited = mode === "note" && !value;
  const isNone =
    (mode === "app" && (!value || value.type === "none")) ||
    (mode === "note" && value?.type === "none");

  return (
    <OptionSheet
      isPresented={isPresented}
      onDismiss={onDismiss}
      snapPoints={["half", "full"]}
      title={mode === "app" ? "App Background" : "Note Background"}>
      <View className="gap-4 pb-6">
        <View className="flex-row gap-2">
          {mode === "note" && (
            <Pressable
              onPress={() => handleSelect(null)}
              className={`flex-1 flex-row items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl border ${
                isInherited
                  ? "border-primary bg-primary/10"
                  : "border-border bg-background-element"
              }`}>
              <RotateCcw
                size={14}
                color={isInherited ? colors.primary : colors.textSecondary}
              />
              <Text
                className={`text-xs font-semibold ${
                  isInherited ? "text-primary" : "text-text"
                }`}>
                App Default
              </Text>
            </Pressable>
          )}

          <Pressable
            onPress={() => handleSelect({ type: "none" })}
            className={`flex-1 flex-row items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl border ${
              isNone
                ? "border-primary bg-primary/10"
                : "border-border bg-background-element"
            }`}>
            <Ban
              size={14}
              color={isNone ? colors.primary : colors.textSecondary}
            />
            <Text
              className={`text-xs font-semibold ${
                isNone ? "text-primary" : "text-text"
              }`}>
              None
            </Text>
          </Pressable>

          <Pressable
            disabled={isPicking}
            onPress={handlePickCustomImage}
            className={`flex-1 flex-row items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl border ${
              value?.type === "image"
                ? "border-primary bg-primary/10"
                : "border-border bg-background-element"
            }`}>
            {isPicking ? (
              <ActivityIndicator size="small" color={colors.primary} />
            ) : (
              <ImagePlus
                size={14}
                color={
                  value?.type === "image"
                    ? colors.primary
                    : colors.textSecondary
                }
              />
            )}
            <Text
              className={`text-xs font-semibold ${
                value?.type === "image" ? "text-primary" : "text-text"
              }`}>
              {isPicking ? "Picking..." : "Photo"}
            </Text>
          </Pressable>
        </View>

        {previewUri && (
          <View className="h-24 rounded-2xl overflow-hidden border border-border">
            <Image
              source={{ uri: previewUri }}
              resizeMode="cover"
              className="w-full h-full"
            />
          </View>
        )}

        <View className="gap-2">
          <Text className="text-xs font-semibold uppercase tracking-wider text-text-secondary">
            Presets
          </Text>
          <View className="flex-row flex-wrap gap-2">
            {BACKGROUND_PRESETS.map((preset) => {
              const isSelected =
                value?.type === "preset" && value.value === preset.id;
              const swatchColor = isDark
                ? preset.darkColors[0]
                : preset.lightColors[0];
              return (
                <Pressable
                  key={preset.id}
                  onPress={() =>
                    handleSelect({
                      type: "preset",
                      value: preset.id,
                      opacity: currentOpacity,
                    })
                  }
                  className={`flex-row items-center gap-2 px-3 py-2 rounded-xl border ${
                    isSelected
                      ? "border-primary bg-primary/10"
                      : "border-border bg-background-element"
                  }`}>
                  <View
                    className="w-4 h-4 rounded-full border border-border"
                    style={{ backgroundColor: swatchColor }}
                  />
                  <Text
                    className={`text-xs font-medium ${
                      isSelected ? "text-primary font-semibold" : "text-text"
                    }`}>
                    {preset.label}
                  </Text>
                  {isSelected && <Check size={13} color={colors.primary} />}
                </Pressable>
              );
            })}
          </View>
        </View>

        {value && value.type !== "none" && (
          <View className="gap-2">
            <Text className="text-xs font-semibold uppercase tracking-wider text-text-secondary">
              Intensity
            </Text>
            <View className="flex-row gap-2">
              {BACKGROUND_OPACITY_LEVELS.map((level) => {
                const active = Math.abs(currentOpacity - level.value) < 0.08;
                return (
                  <Pressable
                    key={level.label}
                    onPress={() =>
                      handleSelect({ ...value, opacity: level.value })
                    }
                    className={`flex-1 py-2 rounded-xl border items-center ${
                      active
                        ? "border-primary bg-primary/10"
                        : "border-border bg-background-element"
                    }`}>
                    <Text
                      className={`text-xs font-semibold ${
                        active ? "text-primary" : "text-text-secondary"
                      }`}>
                      {level.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
        )}
      </View>
    </OptionSheet>
  );
}
