"use client";

import * as React from "react";
import toast from "react-hot-toast";
import { Ban, Check, Image as ImageIcon, ImagePlus, Loader2, RotateCcw } from "lucide-react";
import {
  BACKGROUND_OPACITY_LEVELS,
  BACKGROUND_PRESETS,
  getBackgroundPreset,
  type BackgroundSettings,
  type NoteSettings,
  type UserSettings,
} from "@repo/types";
import { Button } from "@/components/ui/button";
import { NewBadge } from "@/components/ui/new-badge";
import { markFeatureSeen } from "@/lib/stores/feature-discovery-store";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { useUploadMedia } from "@/lib/api/media.api";

export function NoteBackgroundLayer({
  background,
}: {
  background: BackgroundSettings | null | undefined;
}) {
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

  const imageUri = background.localUri || background.value;
  if (background.type === "image" && imageUri) {
    const scrimOpacity = Math.max(0.35, Math.min(0.88, 1 - intensity * 0.55));
    return (
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 z-0">
        <div
          className="absolute inset-0 bg-cover bg-center"
          style={{ backgroundImage: `url("${imageUri}")` }}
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

interface NoteBackgroundPickerProps {
  noteSettings: NoteSettings | null | undefined;
  userSettings: UserSettings | undefined;
  onUpdateNoteBackground: (next: BackgroundSettings | null) => void;
  onUpdateAppBackground: (next: BackgroundSettings) => void;
}

export function NoteBackgroundPicker({
  noteSettings,
  userSettings,
  onUpdateNoteBackground,
  onUpdateAppBackground,
}: NoteBackgroundPickerProps) {
  const [scope, setScope] = React.useState<"note" | "app">("note");
  const fileInputRef = React.useRef<HTMLInputElement | null>(null);
  const uploadMedia = useUploadMedia();

  const currentValue =
    scope === "note" ? noteSettings?.background : userSettings?.background;
  const currentOpacity = currentValue?.opacity ?? 0.55;
  const previewUri =
    currentValue?.type === "image"
      ? currentValue.localUri || currentValue.value || null
      : null;

  const applyChange = (next: BackgroundSettings | null) => {
    if (scope === "note") {
      onUpdateNoteBackground(next);
    } else {
      onUpdateAppBackground(next ?? { type: "none" });
    }
  };

  async function handleFileSelected(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    try {
      const uploaded = await uploadMedia.mutateAsync({
        file,
        folder: "backgrounds",
      });
      if (uploaded?.url) {
        applyChange({
          type: "image",
          value: uploaded.url,
          opacity: currentOpacity,
        });
      }
    } catch {
      toast.error("Failed to upload background image");
    }
  }

  const isInherited = scope === "note" && !currentValue;
  const isNone =
    (scope === "app" && (!currentValue || currentValue.type === "none")) ||
    (scope === "note" && currentValue?.type === "none");

  return (
    <Sheet
      onOpenChange={(open) => {
        if (open) markFeatureSeen("note_background");
      }}
    >
      <SheetTrigger
        render={
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label="Note background"
            className={`relative size-8 ${
              noteSettings?.background && noteSettings.background.type !== "none"
                ? "text-primary"
                : "text-muted-foreground"
            }`}
          >
            <ImageIcon className="size-3.5" />
            <NewBadge
              featureId="note_background"
              compact
              className="absolute top-1 right-1"
            />
          </Button>
        }
      />
      <SheetContent side="right" className="w-full sm:max-w-sm">
        <SheetHeader>
          <SheetTitle className="text-sm">Background</SheetTitle>
          <SheetDescription className="text-xs">
            Customize this note or set a synced default for all notes.
          </SheetDescription>
        </SheetHeader>

        <div className="space-y-4 px-4 pb-6">
          <div className="grid grid-cols-2 gap-1 rounded-lg border border-border bg-muted/40 p-1">
            <button
              type="button"
              onClick={() => setScope("note")}
              className={`rounded-md py-1.5 text-xs font-medium transition-colors ${
                scope === "note"
                  ? "bg-background text-foreground shadow-xs"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              This Note
            </button>
            <button
              type="button"
              onClick={() => {
                setScope("app");
                markFeatureSeen("app_background");
              }}
              className={`inline-flex items-center justify-center gap-1.5 rounded-md py-1.5 text-xs font-medium transition-colors ${
                scope === "app"
                  ? "bg-background text-foreground shadow-xs"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <span>App Default</span>
              <NewBadge featureId="app_background" />
            </button>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {scope === "note" && (
              <Button
                type="button"
                size="sm"
                variant={isInherited ? "default" : "outline"}
                onClick={() => applyChange(null)}
                className="h-8 text-xs gap-1.5"
              >
                <RotateCcw className="size-3" />
                App Default
              </Button>
            )}

            <Button
              type="button"
              size="sm"
              variant={isNone ? "default" : "outline"}
              onClick={() => applyChange({ type: "none" })}
              className="h-8 text-xs gap-1.5"
            >
              <Ban className="size-3" />
              None
            </Button>

            <Button
              type="button"
              size="sm"
              variant={currentValue?.type === "image" ? "default" : "outline"}
              disabled={uploadMedia.isPending}
              onClick={() => fileInputRef.current?.click()}
              className="h-8 text-xs gap-1.5"
            >
              {uploadMedia.isPending ? (
                <Loader2 className="size-3 animate-spin" />
              ) : (
                <ImagePlus className="size-3" />
              )}
              {uploadMedia.isPending ? "Uploading…" : "Upload Image"}
            </Button>

            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              onChange={(e) => void handleFileSelected(e)}
              className="hidden"
            />
          </div>

          {previewUri && (
            <div className="h-28 w-full overflow-hidden rounded-lg border border-border">
              <img
                src={previewUri}
                alt="Selected background"
                className="h-full w-full object-cover"
              />
            </div>
          )}

          <div className="space-y-2">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
              Presets
            </p>
            <div className="flex flex-wrap gap-1.5">
              {BACKGROUND_PRESETS.map((preset) => {
                const selected =
                  currentValue?.type === "preset" &&
                  currentValue.value === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() =>
                      applyChange({
                        type: "preset",
                        value: preset.id,
                        opacity: currentOpacity,
                      })
                    }
                    className={`flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs transition-colors ${
                      selected
                        ? "border-primary bg-primary/10 text-foreground font-medium"
                        : "border-border bg-muted/30 text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    <span
                      className="size-3.5 rounded-full border border-border"
                      style={{
                        background: `linear-gradient(135deg, ${preset.darkColors[0]}, ${preset.lightColors[0]})`,
                      }}
                    />
                    <span>{preset.label}</span>
                    {selected && <Check className="size-3 text-primary" />}
                  </button>
                );
              })}
            </div>
          </div>

          {currentValue && currentValue.type !== "none" && (
            <div className="space-y-2">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                Intensity
              </p>
              <div className="grid grid-cols-3 gap-1.5">
                {BACKGROUND_OPACITY_LEVELS.map((level) => {
                  const active = Math.abs(currentOpacity - level.value) < 0.08;
                  return (
                    <Button
                      key={level.label}
                      type="button"
                      size="sm"
                      variant={active ? "default" : "outline"}
                      onClick={() =>
                        applyChange({ ...currentValue, opacity: level.value })
                      }
                      className="h-8 text-xs"
                    >
                      {level.label}
                    </Button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}
