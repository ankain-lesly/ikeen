"use client";

import * as React from "react";
import type { NewFeatureId } from "@repo/types";
import { useFeatureDiscoveryStore } from "@/lib/stores/feature-discovery-store";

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
  className = "",
}: NewBadgeProps) {
  const [mounted, setMounted] = React.useState(false);
  const isSeen = useFeatureDiscoveryStore((s) => Boolean(s.seen[featureId]));

  React.useEffect(() => {
    setMounted(true);
  }, []);

  if (!mounted || isSeen) return null;

  if (compact) {
    return (
      <span
        aria-hidden="true"
        className={`inline-block size-2 rounded-full bg-green-600 ${className}`}
      />
    );
  }

  return (
    <span
      className={`inline-flex items-center rounded-full bg-green-600 px-1.5 py-0.5 text-[10px] font-semibold leading-none text-white ${className}`}
    >
      {text}
    </span>
  );
}
