import { useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  Text,
  View,
} from "react-native";
import { Image } from "expo-image";
import { Ban, Check, ImagePlus, RotateCcw } from "lucide-react-native";
import {
  BACKGROUND_OPACITY_LEVELS,
  BACKGROUND_PRESETS,
  type BackgroundSettings,
} from "@repo/types";
import { OptionSheet } from "@/components/ui/option-sheet";
import { NativeSegmentedRow } from "@/components/ui/segmented-control";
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

type PickerTab = "colors" | "photo" | "none";

const MODE_TABS: readonly { key: PickerTab; label: string }[] = [
  { key: "colors", label: "Colors" },
  { key: "photo", label: "Photo" },
  { key: "none", label: "None" },
];

export function BackgroundPickerSheet({
  isPresented,
  onDismiss,
  mode,
  targetId,
  value,
  onChange,
}: BackgroundPickerSheetProps) {
  const colors = useTheme();
  const [isPicking, setIsPicking] = useState(false);

  const deriveTab = (bg: BackgroundSettings | null | undefined): PickerTab => {
    if (bg?.type === "image") return "photo";
    if (!bg || bg.type === "none") return "none";
    return "colors";
  };

  const [activeTab, setActiveTab] = useState<PickerTab>(() => deriveTab(value));
  const syncKey = `${isPresented}:${value?.type ?? ""}`;
  const [prevSyncKey, setPrevSyncKey] = useState(syncKey);

  if (syncKey !== prevSyncKey) {
    setPrevSyncKey(syncKey);
    if (isPresented) {
      setActiveTab(deriveTab(value));
    }
  }

  const currentOpacity = value?.opacity ?? 0.55;
  const previewUri =
    value?.type === "image" ? value.localUri || value.value || null : null;

  const handleSelect = async (next: BackgroundSettings | null) => {
    Haptics.selectionAsync();
    await onChange(next);
  };

  const handleTabChange = (tab: PickerTab) => {
    setActiveTab(tab);
    if (tab === "none") {
      void handleSelect(null);
    }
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

      if (mode === "note") {
        await enqueueMediaUpload({
          id: first.id,
          entity: "note_background",
          entityId: targetId,
          localUri: first.localUri,
        });
        void processMediaUploadQueue();
      }
    } catch {
      toast.error("Could not pick background image");
    } finally {
      setIsPicking(false);
    }
  };

  const hasNoteOverride = mode === "note" && !!value;
  const activeOpacityKey =
    BACKGROUND_OPACITY_LEVELS.find(
      (l) => Math.abs(currentOpacity - l.value) < 0.08,
    )?.label ?? "Balanced";

  return (
    <OptionSheet
      isPresented={isPresented}
      onDismiss={onDismiss}
      title={mode === "app" ? "App Background" : "Note Background"}
      rightHeader={
        hasNoteOverride ? (
          <Pressable
            onPress={() => void handleSelect(null)}
            hitSlop={8}
            className="flex-row items-center gap-1 px-2.5 py-1 rounded-full bg-background-element border border-border active:opacity-75">
            <RotateCcw size={12} color={colors.textSecondary} />
            <Text className="text-xs font-medium text-text-secondary">
              App Default
            </Text>
          </Pressable>
        ) : undefined
      }>
      <View className="gap-4 pb-2">
        {/* Top Native Segmented Mode Tabs */}
        <NativeSegmentedRow
          options={MODE_TABS}
          selected={activeTab}
          onSelect={handleTabChange}
        />

        {/* Tab Body */}
        {activeTab === "colors" && (
          <View className="flex-row flex-wrap justify-between gap-y-3 px-1">
            {BACKGROUND_PRESETS.map((preset) => {
              const isSelected =
                value?.type === "preset" && value.value === preset.id;
              return (
                <Pressable
                  key={preset.id}
                  accessibilityRole="button"
                  accessibilityLabel={preset.label}
                  onPress={() =>
                    void handleSelect({
                      type: "preset",
                      value: preset.id,
                      opacity: currentOpacity,
                    })
                  }
                  className="w-[15%] items-center justify-center active:opacity-80">
                  <View
                    className={`w-11 h-11 rounded-full items-center justify-center ${
                      isSelected
                        ? "border-2 border-foreground"
                        : "border border-border/50"
                    }`}
                    style={{ backgroundColor: preset.swatchColor }}>
                    {isSelected && (
                      <Check size={18} color="#ffffff" strokeWidth={2.8} />
                    )}
                  </View>
                </Pressable>
              );
            })}
          </View>
        )}

        {activeTab === "photo" && (
          <View className="gap-3">
            {previewUri && (
              <View className="h-32 rounded-2xl overflow-hidden border border-border">
                <Image
                  source={{ uri: previewUri }}
                  contentFit="cover"
                  cachePolicy="memory-disk"
                  style={{ width: "100%", height: "100%" }}
                />
              </View>
            )}
            <Pressable
              disabled={isPicking}
              onPress={handlePickCustomImage}
              className="flex-row items-center justify-center gap-2 py-3 px-4 rounded-xl border border-border bg-background-element active:opacity-80">
              {isPicking ? (
                <ActivityIndicator size="small" color={colors.primary} />
              ) : (
                <ImagePlus size={16} color={colors.primary} />
              )}
              <Text className="text-sm font-semibold text-text">
                {isPicking
                  ? "Picking..."
                  : previewUri
                    ? "Change Photo"
                    : "Choose Photo"}
              </Text>
            </Pressable>
          </View>
        )}

        {activeTab === "none" && (
          <View className="items-center justify-center py-5 gap-1.5">
            <Ban size={20} color={colors.textSecondary} />
            <Text className="text-xs text-text-secondary">
              {mode === "app"
                ? "Using default theme background"
                : "Plain background for this note"}
            </Text>
          </View>
        )}

        {/* Intensity Native Segmented Selector */}
        {value && value.type !== "none" && activeTab !== "none" && (
          <View className="gap-2 pt-1">
            <Text className="text-xs font-semibold uppercase tracking-wider text-text-secondary">
              Intensity
            </Text>
            <NativeSegmentedRow
              options={BACKGROUND_OPACITY_LEVELS.map((l) => ({
                key: l.label,
                label: l.label,
              }))}
              selected={activeOpacityKey}
              onSelect={(label) => {
                const found = BACKGROUND_OPACITY_LEVELS.find(
                  (l) => l.label === label,
                );
                if (found) {
                  void handleSelect({ ...value, opacity: found.value });
                }
              }}
            />
          </View>
        )}
      </View>
    </OptionSheet>
  );
}
