import React, { useCallback, useEffect, useRef, useState } from "react";
import { useShareIntentContext } from "expo-share-intent";
import { ShareTargetSheet } from "./share-target-sheet";

export function ShareIntentReceiver() {
  const { hasShareIntent, shareIntent, resetShareIntent } =
    useShareIntentContext();
  const [intentSeq, setIntentSeq] = useState(0);
  const lastIntentRef = useRef<typeof shareIntent | null>(null);

  // Increment a monotonic key whenever a new active shareIntent object arrives
  // so sharing identical text/URLs consecutively always mounts a fresh sheet.
  useEffect(() => {
    if (hasShareIntent && shareIntent && shareIntent !== lastIntentRef.current) {
      lastIntentRef.current = shareIntent;
      setIntentSeq((seq) => seq + 1);
    } else if (!hasShareIntent) {
      lastIntentRef.current = null;
    }
  }, [hasShareIntent, shareIntent]);

  const handleDismiss = useCallback(() => {
    lastIntentRef.current = null;
    resetShareIntent(true);
  }, [resetShareIntent]);

  if (!hasShareIntent || !shareIntent) return null;

  return (
    <ShareTargetSheet
      key={intentSeq}
      isPresented={hasShareIntent}
      onDismiss={handleDismiss}
      shareIntent={shareIntent}
    />
  );
}
