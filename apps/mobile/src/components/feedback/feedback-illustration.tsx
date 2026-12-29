import React, { memo } from "react";
import Svg, { Circle, G, Path, Rect } from "react-native-svg";
import { useTheme } from "@/hooks/use-theme";

interface FeedbackIllustrationProps {
  width?: number;
  height?: number;
}

/**
 * Pure transparent, theme-adaptive vector illustration for the Feedback starter screen.
 */
export const FeedbackIllustration = memo(function FeedbackIllustration({
  width = 210,
  height = 156,
}: FeedbackIllustrationProps) {
  const colors = useTheme();

  return (
    <Svg
      width={width}
      height={height}
      viewBox="0 0 210 156"
      fill="none"
      accessibilityLabel="Share feedback illustration">
      {/* Subtle floating decorative accents */}
      <Circle cx="28" cy="40" r="5" fill={colors.primary} fillOpacity={0.22} />
      <Circle cx="182" cy="112" r="4" fill={colors.primary} fillOpacity={0.28} />
      <Path
        d="M178 28L180.4 33.6L186 36L180.4 38.4L178 44L175.6 38.4L170 36L175.6 33.6L178 28Z"
        fill={colors.primary}
        fillOpacity={0.65}
      />
      <Path
        d="M36 118L37.6 121.6L41.2 123.2L37.6 124.8L36 128.4L34.4 124.8L30.8 123.2L34.4 121.6L36 118Z"
        fill={colors.textSecondary}
        fillOpacity={0.4}
      />

      {/* Tilted note sheet */}
      <G transform="rotate(-6 92 84)">
        <Rect
          x="44"
          y="34"
          width="96"
          height="104"
          rx="16"
          fill={colors.primary}
          fillOpacity={0.07}
          stroke={colors.foreground}
          strokeOpacity={0.22}
          strokeWidth={1.8}
        />
        {/* Note text lines */}
        <Rect
          x="60"
          y="54"
          width="48"
          height="6"
          rx="3"
          fill={colors.foreground}
          fillOpacity={0.55}
        />
        <Rect
          x="60"
          y="70"
          width="64"
          height="5"
          rx="2.5"
          fill={colors.textSecondary}
          fillOpacity={0.35}
        />
        <Rect
          x="60"
          y="83"
          width="54"
          height="5"
          rx="2.5"
          fill={colors.textSecondary}
          fillOpacity={0.28}
        />
        <Rect
          x="60"
          y="96"
          width="40"
          height="5"
          rx="2.5"
          fill={colors.textSecondary}
          fillOpacity={0.22}
        />
        {/* Subtle check badge on note */}
        <Circle
          cx="68"
          cy="116"
          r="8"
          fill={colors.primary}
          fillOpacity={0.16}
        />
        <Path
          d="M64.5 116L67 118.5L71.8 113.5"
          stroke={colors.primary}
          strokeWidth={2}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </G>

      {/* Overlapping feedback speech bubble */}
      <G>
        <Path
          d="M110 42H164C171.732 42 178 48.268 178 56V86C178 93.732 171.732 100 164 100H134L118 113V100H110C102.268 100 96 93.732 96 86V56C96 48.268 102.268 42 110 42Z"
          fill={colors.background}
          stroke={colors.primary}
          strokeWidth={2}
          strokeLinejoin="round"
        />
        {/* Heart / positive reaction glyph inside bubble */}
        <Path
          d="M137 82.5C137 82.5 124 74.8 124 66.8C124 62.7 127.2 59.5 131.2 59.5C133.7 59.5 135.9 60.8 137 62.8C138.1 60.8 140.3 59.5 142.8 59.5C146.8 59.5 150 62.7 150 66.8C150 74.8 137 82.5 137 82.5Z"
          fill={colors.primary}
          fillOpacity={0.2}
          stroke={colors.primary}
          strokeWidth={2}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </G>

      {/* Minimalist floating pen stroke */}
      <Path
        d="M148 126C155 122 162 128 170 123"
        stroke={colors.primary}
        strokeOpacity={0.5}
        strokeWidth={2.2}
        strokeLinecap="round"
      />
    </Svg>
  );
});
