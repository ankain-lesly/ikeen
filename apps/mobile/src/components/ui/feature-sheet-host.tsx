import React, { useEffect } from "react";
import { Linking, Pressable, Text, View } from "react-native";
import {
  Bot,
  Calendar,
  CloudOff,
  FolderOpen,
  Images,
  Info,
  Layers,
  Palette,
  PenLine,
  Search,
  ShieldCheck,
  Sparkles,
  StickyNote,
  Wallpaper,
  X,
  type LucideIcon,
} from "lucide-react-native";
import type { FeatureGuideIcon } from "@repo/types";
import * as Haptics from "@/lib/haptics";
import { useTheme } from "@/hooks/use-theme";
import { OptionSheet } from "@/components/ui/option-sheet";
import { useFeatureSheetStore } from "@/lib/settings/feature-discovery-store";

const ICON_MAP: Record<FeatureGuideIcon, LucideIcon> = {
  images: Images,
  sparkles: Sparkles,
  palette: Palette,
  wallpaper: Wallpaper,
  "folder-open": FolderOpen,
  "sticky-note": StickyNote,
  bot: Bot,
  search: Search,
  "pen-line": PenLine,
  "cloud-off": CloudOff,
  "shield-check": ShieldCheck,
  layers: Layers,
  info: Info,
  calendar: Calendar,
};

interface FeatureSheetHostProps {
  /** Set true when mounted inside a native RN <Modal> so it takes priority over the root host */
  isModalHost?: boolean;
}

/**
 * Global host for the Feature Guide Sheet.
 * Mounted once at the root layout alongside `<Toast />`, and optionally inside full-screen `<Modal>`s.
 */
export function FeatureSheetHost({
  isModalHost = false,
}: FeatureSheetHostProps) {
  const colors = useTheme();
  const activeGuide = useFeatureSheetStore((s) => s.activeGuide);
  const modalHostCount = useFeatureSheetStore((s) => s.modalHostCount);
  const registerModalHost = useFeatureSheetStore((s) => s.registerModalHost);
  const unregisterModalHost = useFeatureSheetStore(
    (s) => s.unregisterModalHost,
  );
  const confirm = useFeatureSheetStore((s) => s.confirm);
  const triggerSecondary = useFeatureSheetStore((s) => s.triggerSecondary);
  const dismiss = useFeatureSheetStore((s) => s.dismiss);

  useEffect(() => {
    if (!isModalHost) return;
    registerModalHost();
    return () => unregisterModalHost();
  }, [isModalHost, registerModalHost, unregisterModalHost]);

  const isSuppressedByModal = !isModalHost && modalHostCount > 0;
  const visibleGuide = isSuppressedByModal ? null : activeGuide;

  const HeroIcon = visibleGuide ? ICON_MAP[visibleGuide.icon] : Info;

  const handlePrimaryPress = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    confirm();
  };

  const handleSecondaryPress = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    const url = visibleGuide?.secondaryAction?.url;
    if (url) {
      dismiss();
      void Linking.openURL(url);
      return;
    }
    triggerSecondary();
  };

  return (
    <OptionSheet isPresented={Boolean(visibleGuide)} onDismiss={dismiss}>
      {visibleGuide ? (
        <View className="w-full pt-2 pb-4 px-2">
          <Pressable
            onPress={dismiss}
            className="size-11 rounded-full bg-background border border-border absolute top-2 right-2 items-center justify-center">
            <X size={20} color={colors.text} />
          </Pressable>
          {/* Hero */}
          <View className="items-center mb-6">
            <View
              className="w-14 h-14 rounded-full items-center justify-center mb-4"
              // style={{ backgroundColor: `${colors.primary}1F` }}
              >
              <HeroIcon size={28} color={colors.primary} strokeWidth={1.8} />
            </View>
            <Text
              className="text-xl font-bold text-center tracking-tight"
              style={{ color: colors.text }}>
              {visibleGuide.title}
            </Text>
            {visibleGuide.subtitle ? (
              <Text
                className="text-sm text-center mt-1.5 leading-5 px-2"
                style={{ color: colors.textSecondary }}>
                {visibleGuide.subtitle}
              </Text>
            ) : null}
          </View>

          {/* Highlights (borderless typography rows) */}
          <View className="w-full gap-4 mb-7 px-1">
            {visibleGuide.points.map((point, index) => {
              const PointIcon = ICON_MAP[point.icon];
              return (
                <View
                  key={`${point.title}-${index}`}
                  className="flex-row items-start gap-3.5">
                  <View className="pt-0.5">
                    <PointIcon
                      size={20}
                      color={colors.textSecondary}
                      strokeWidth={1.8}
                    />
                  </View>
                  <View className="flex-1 min-w-0">
                    <Text
                      className="text-sm font-semibold leading-5"
                      style={{ color: colors.text }}>
                      {point.title}
                    </Text>
                    <Text
                      className="text-[13px] leading-[19px] mt-0.5"
                      style={{ color: colors.textSecondary }}>
                      {point.description}
                    </Text>
                  </View>
                </View>
              );
            })}
          </View>

          {/* Action Footer */}
          <View className="w-full gap-2.5">
            <Pressable
              onPress={handlePrimaryPress}
              accessibilityRole="button"
              className="w-full h-12 rounded-full items-center justify-center active:opacity-85"
              style={{ backgroundColor: colors.primary }}>
              <Text className="text-[15px] font-semibold text-black">
                {visibleGuide.primaryAction?.label ?? "Got it"}
              </Text>
            </Pressable>

            {visibleGuide.secondaryAction ? (
              <Pressable
                onPress={handleSecondaryPress}
                accessibilityRole="button"
                className="w-full h-11 rounded-full items-center justify-center active:opacity-75"
                style={{ backgroundColor: colors.backgroundElement }}>
                <Text
                  className="text-sm font-medium"
                  style={{ color: colors.text }}>
                  {visibleGuide.secondaryAction.label}
                </Text>
              </Pressable>
            ) : null}
          </View>
        </View>
      ) : null}
    </OptionSheet>
  );
}
