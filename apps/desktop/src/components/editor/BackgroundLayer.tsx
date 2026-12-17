import { getBackgroundPreset, type BackgroundSettings } from "@repo/types";
import { getMediaDisplayUri } from "@/lib/media/file-system";

interface BackgroundLayerProps {
  background: BackgroundSettings | null | undefined;
}

export function BackgroundLayer({ background }: BackgroundLayerProps) {
  if (!background || background.type === "none") return null;

  const intensity = Math.max(0.15, Math.min(0.95, background.opacity ?? 0.55));

  if (background.type === "color" && background.value) {
    return (
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-0"
        style={{ backgroundColor: background.value, opacity: intensity }}
      />
    );
  }

  if (background.type === "preset") {
    const preset = getBackgroundPreset(background.value);
    if (!preset) return null;
    const isDark =
      typeof document !== "undefined" &&
      document.documentElement.classList.contains("dark");

    return (
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-0"
        style={{
          background: isDark ? preset.darkCss : preset.lightCss,
          opacity: intensity,
        }}
      />
    );
  }

  if (background.type === "image") {
    const displayUri = getMediaDisplayUri({
      id: "bg",
      mediaType: "image",
      localUri: background.localUri ?? undefined,
      url: background.value ?? undefined,
    });
    if (!displayUri) return null;

    const scrimOpacity = Math.max(0.35, Math.min(0.88, 1 - intensity * 0.55));
    return (
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 z-0">
        <div
          className="absolute inset-0 bg-cover bg-center"
          style={{ backgroundImage: `url("${displayUri}")` }}
        />
        <div
          className="absolute inset-0 bg-background"
          style={{ opacity: scrimOpacity }}
        />
      </div>
    );
  }

  return null;
}
