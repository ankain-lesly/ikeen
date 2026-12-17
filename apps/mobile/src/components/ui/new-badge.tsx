import { Text, View } from "react-native";
import type { NewFeatureId } from "@repo/types";
import { useFeatureDiscoveryStore } from "@/lib/settings/feature-discovery-store";

export type Props = {
  text?: string;
  featureId?: NewFeatureId;
  compact?: boolean;
  className?: string;
  isAbsolute?: boolean;
};

export function NewBadge({
  text = "New",
  featureId,
  compact = false,
  className = "",
  isAbsolute = false,
}: Props) {
  const isSeen = useFeatureDiscoveryStore((s) =>
    featureId ? Boolean(s.seen[featureId]) : false,
  );

  if (featureId && isSeen) return null;

  if (compact) {
    const pos = isAbsolute ? "absolute top-1 right-1" : "";
    return (
      <View
        pointerEvents="none"
        className={`w-2 h-2 rounded-full bg-green-600 ${pos} ${className}`}
      />
    );
  }

  const pos = isAbsolute ? "absolute -top-1 -right-2" : "";
  return (
    <Text
      className={`text-white bg-green-600 px-1.5 py-0.5 rounded-full text-[10px] leading-3 font-semibold overflow-hidden ${pos} ${className}`}>
      {text}
    </Text>
  );
}
