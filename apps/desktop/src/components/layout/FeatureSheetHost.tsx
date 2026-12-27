"use client";

import {
  Bot,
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
  Wallpaper,Calendar,
  type LucideIcon,
  X,
} from "lucide-react";
import type { FeatureGuideIcon } from "@repo/types";
import { useFeatureSheetStore } from "@/stores/use-feature-discovery";
import {
  Drawer,
  DrawerContent,
  DrawerTitle,
  DrawerDescription,
  DrawerFooter,
} from "@/components/ui/drawer";
import { Button } from "@/components/ui/button";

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

export function FeatureSheetHost() {
  const activeGuide = useFeatureSheetStore((s) => s.activeGuide);
  const confirm = useFeatureSheetStore((s) => s.confirm);
  const triggerSecondary = useFeatureSheetStore((s) => s.triggerSecondary);
  const dismiss = useFeatureSheetStore((s) => s.dismiss);

  const HeroIcon = activeGuide ? ICON_MAP[activeGuide.icon] : Info;

  const handleSecondaryPress = () => {
    const url = activeGuide?.secondaryAction?.url;
    if (url) {
      dismiss();
      window.open(url, "_blank");
      return;
    }
    triggerSecondary();
  };

  if (!activeGuide) return null;

  return (
    <Drawer
      open={Boolean(activeGuide)}
      // handle={true}
      showSwipeHandle
      onOpenChange={(open) => !open && dismiss()}>
      <DrawerContent className="overflow-hidden bg-background">
        <Button
          onClick={() => dismiss()}
          type="button"
          className="size-11 rounded-full bg-background border border-border absolute top-2 right-2">
          <X size={22} className="text-foreground " />
        </Button>
        <div className="sm:max-w-md mx-auto flex flex-col">
          <div className="flex-1 flex flex-col p-6 pt-12 overflow-y-auto">
            {/* Hero */}
            <div className="flex flex-col items-center text-center mb-8 shrink-0">
              <div className="w-16 h-16 rounded-full flex items-center justify-center mb-4 shrink-0">
                <HeroIcon className="w-8 h-8 text-primary" strokeWidth={1.8} />
              </div>
              <DrawerTitle className="text-2xl font-bold tracking-tight">
                {activeGuide.title}
              </DrawerTitle>
              {activeGuide.subtitle && (
                <DrawerDescription className="text-base mt-2 text-muted-foreground leading-relaxed px-4">
                  {activeGuide.subtitle}
                </DrawerDescription>
              )}
            </div>

            {/* Points */}
            <div className="flex flex-col gap-6 mb-8 px-2 flex-1 min-h-0">
              {activeGuide.points.map((point, index) => {
                const PointIcon = ICON_MAP[point.icon];
                return (
                  <div
                    key={`${point.title}-${index}`}
                    className="flex items-start gap-4">
                    <div className="mt-0.5 shrink-0">
                      <PointIcon
                        className="w-5 h-5 text-muted-foreground"
                        strokeWidth={1.8}
                      />
                    </div>
                    <div className="flex-1 min-w-0">
                      <h4 className="text-sm font-semibold leading-tight text-foreground">
                        {point.title}
                      </h4>
                      <p className="text-[13px] leading-snug mt-1 text-muted-foreground">
                        {point.description}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Footer */}
            <DrawerFooter className="flex flex-col gap-3 p-0 pt-6 mt-auto border-t shrink-0">
              <Button
                onClick={confirm}
                className="w-full h-11 rounded-none text-base font-semibold shadow-sm"
                size="lg">
                {activeGuide.primaryAction?.label ?? "Got it"}
              </Button>
              {activeGuide.secondaryAction && (
                <Button
                  variant="ghost"
                  onClick={handleSecondaryPress}
                  className="w-full h-10 rounded-none text-sm font-medium text-muted-foreground hover:text-foreground">
                  {activeGuide.secondaryAction.label}
                </Button>
              )}
            </DrawerFooter>
          </div>
        </div>
      </DrawerContent>
    </Drawer>
  );
}
