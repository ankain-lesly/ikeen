import { useRef, useState } from "react";
import { Ban, Check, ImagePlus, Loader2, RotateCcw } from "lucide-react";
import {
  BACKGROUND_OPACITY_LEVELS,
  BACKGROUND_PRESETS,
  type BackgroundSettings,
} from "@repo/types";
import { Button } from "@/components/ui/button";
import {
  getMediaDisplayUri,
  saveMediaAssetToSandbox,
} from "@/lib/media/file-system";
import {
  enqueueMediaUpload,
  processMediaUploadQueue,
} from "@/lib/media/upload-service";
import { newId } from "@/lib/queries/query-utils";

interface BackgroundPickerControlsProps {
  mode: "app" | "note";
  targetId: string;
  value: BackgroundSettings | null | undefined;
  onChange: (next: BackgroundSettings | null) => Promise<void> | void;
}

export function BackgroundPickerControls({
  mode,
  targetId,
  value,
  onChange,
}: BackgroundPickerControlsProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [isPicking, setIsPicking] = useState(false);

  const currentOpacity = value?.opacity ?? 0.55;
  const isInherited = mode === "note" && !value;
  const isNone =
    (mode === "app" && (!value || value.type === "none")) ||
    (mode === "note" && value?.type === "none");

  const previewUri =
    value?.type === "image"
      ? getMediaDisplayUri({
          id: "bg",
          mediaType: "image",
          localUri: value.localUri ?? undefined,
          url: value.value ?? undefined,
        })
      : "";

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    try {
      setIsPicking(true);
      const jobId = newId();
      const saved = await saveMediaAssetToSandbox(file, jobId);

      await onChange({
        type: "image",
        localUri: saved.localUri,
        opacity: currentOpacity,
      });

      await enqueueMediaUpload({
        id: jobId,
        entity: mode === "note" ? "note_background" : "user_background",
        entityId: targetId,
        localUri: saved.localUri,
      });
      void processMediaUploadQueue();
    } finally {
      setIsPicking(false);
    }
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-1.5">
        {mode === "note" && (
          <Button
            type="button"
            size="sm"
            variant={isInherited ? "default" : "outline"}
            onClick={() => void onChange(null)}
            className="h-7 text-xs gap-1.5"
          >
            <RotateCcw className="h-3 w-3" />
            App Default
          </Button>
        )}

        <Button
          type="button"
          size="sm"
          variant={isNone ? "default" : "outline"}
          onClick={() => void onChange({ type: "none" })}
          className="h-7 text-xs gap-1.5"
        >
          <Ban className="h-3 w-3" />
          None
        </Button>

        <Button
          type="button"
          size="sm"
          variant={value?.type === "image" ? "default" : "outline"}
          disabled={isPicking}
          onClick={() => inputRef.current?.click()}
          className="h-7 text-xs gap-1.5"
        >
          {isPicking ? (
            <Loader2 className="h-3 w-3 animate-spin" />
          ) : (
            <ImagePlus className="h-3 w-3" />
          )}
          {isPicking ? "Saving..." : "Choose Image"}
        </Button>

        <input
          ref={inputRef}
          type="file"
          accept="image/*"
          onChange={(e) => void handleFileChange(e)}
          className="hidden"
        />
      </div>

      {value?.type === "image" && previewUri && (
        <div className="h-20 w-full overflow-hidden rounded border border-border">
          <img
            src={previewUri}
            alt="Selected background"
            className="h-full w-full object-cover"
          />
        </div>
      )}

      <div className="flex flex-wrap gap-1.5">
        {BACKGROUND_PRESETS.map((preset) => {
          const selected =
            value?.type === "preset" && value.value === preset.id;
          return (
            <button
              key={preset.id}
              type="button"
              onClick={() =>
                void onChange({
                  type: "preset",
                  value: preset.id,
                  opacity: currentOpacity,
                })
              }
              className={`flex items-center gap-1.5 rounded border px-2.5 py-1 text-xs transition-colors ${
                selected
                  ? "border-primary bg-primary/10 text-foreground font-medium"
                  : "border-border bg-muted/30 text-muted-foreground hover:text-foreground"
              }`}
            >
              <span
                className="h-3 w-3 rounded-full border border-border"
                style={{
                  background: `linear-gradient(135deg, ${preset.darkColors[0]}, ${preset.lightColors[0]})`,
                }}
              />
              <span>{preset.label}</span>
              {selected && <Check className="h-3 w-3 text-primary" />}
            </button>
          );
        })}
      </div>

      {value && value.type !== "none" && (
        <div className="flex items-center gap-1.5">
          <span className="text-[11px] text-muted-foreground mr-1">
            Intensity:
          </span>
          {BACKGROUND_OPACITY_LEVELS.map((level) => {
            const active = Math.abs(currentOpacity - level.value) < 0.08;
            return (
              <Button
                key={level.label}
                type="button"
                size="sm"
                variant={active ? "default" : "outline"}
                onClick={() => void onChange({ ...value, opacity: level.value })}
                className="h-6 px-2 text-[11px]"
              >
                {level.label}
              </Button>
            );
          })}
        </div>
      )}
    </div>
  );
}
