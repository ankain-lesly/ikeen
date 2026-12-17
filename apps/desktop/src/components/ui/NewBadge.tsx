import type { NewFeatureId } from "@repo/types";
import { useFeatureDiscoveryStore } from "@/stores/use-feature-discovery";
import { cn } from "@/lib/utils";

interface NewBadgeProps {
  featureId: NewFeatureId;
  text?: string;
  compact?: boolean;
  className?: string;
}

export function NewBadge({
  featureId,
  text = "New",
  compact = false,
  className,
}: NewBadgeProps) {
  const isSeen = useFeatureDiscoveryStore((s) => Boolean(s.seen[featureId]));
  if (isSeen) return null;

  if (compact) {
    return (
      <span
        aria-hidden="true"
        className={cn(
          "inline-block size-2 rounded-full bg-green-600",
          className,
        )}
      />
    );
  }

  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full bg-green-600 px-1.5 py-0.5 text-[10px] font-semibold leading-none text-white",
        className,
      )}
    >
      {text}
    </span>
  );
}
