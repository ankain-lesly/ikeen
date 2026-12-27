import { StyleSheet, View, useColorScheme } from "react-native";
import { Image } from "expo-image";
import { getBackgroundPreset, type BackgroundSettings } from "@repo/types";
import { useTheme } from "@/hooks/use-theme";
import { useLiveUserSettings } from "@/lib/queries/user-settings";

interface BackgroundCanvasProps {
  background: BackgroundSettings | null | undefined;
}

export function BackgroundCanvas({ background }: BackgroundCanvasProps) {
  const colors = useTheme();
  const isDark = useColorScheme() === "dark";

  if (!background || background.type === "none") return null;

  const intensity = Math.max(0.15, Math.min(0.95, background.opacity ?? 0.55));

  if (background.type === "color" && background.value) {
    return (
      <View
        pointerEvents="none"
        style={[
          StyleSheet.absoluteFill,
          { backgroundColor: background.value, opacity: intensity },
        ]}
      />
    );
  }

  if (background.type === "preset") {
    const preset = getBackgroundPreset(background.value);
    if (!preset) return null;
    const [primaryStop, secondaryStop] = isDark
      ? preset.darkColors
      : preset.lightColors;

    return (
      <View pointerEvents="none" style={StyleSheet.absoluteFill}>
        <View
          style={[
            StyleSheet.absoluteFill,
            { backgroundColor: primaryStop, opacity: intensity },
          ]}
        />
        <View
          style={[
            styles.secondaryAccent,
            { backgroundColor: secondaryStop, opacity: intensity * 0.65 },
          ]}
        />
      </View>
    );
  }

  const imageUri = background.localUri || background.value;
  if (background.type === "image" && imageUri) {
    const scrimOpacity = Math.max(0.35, Math.min(0.88, 1 - intensity * 0.55));
    return (
      <View pointerEvents="none" style={StyleSheet.absoluteFill}>
        <Image
          source={{ uri: imageUri }}
          contentFit="cover"
          cachePolicy="memory-disk"
          transition={0}
          style={StyleSheet.absoluteFill}
        />
        <View
          style={[
            StyleSheet.absoluteFill,
            { backgroundColor: colors.background, opacity: scrimOpacity },
          ]}
        />
      </View>
    );
  }

  return null;
}

/**
 * Opaque full-screen background surface for Stack screens and Tab layouts.
 * Renders solid theme base + cached user App Background so Android occludes
 * underlying screens during Stack push/pop transitions (zero transparent overdraw).
 */
export function AppBackgroundSurface({
  override,
}: {
  override?: BackgroundSettings | null;
}) {
  const colors = useTheme();
  const { settings } = useLiveUserSettings(!!override);
  const effective = override !== undefined ? override : settings?.background;

  return (
    <View
      pointerEvents="none"
      style={[StyleSheet.absoluteFill, { backgroundColor: colors.background }]}>
      <BackgroundCanvas background={effective} />
    </View>
  );
}

const styles = StyleSheet.create({
  secondaryAccent: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    height: "45%",
  },
});
