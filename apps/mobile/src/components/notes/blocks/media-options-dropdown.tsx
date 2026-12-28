import React, { useCallback, useMemo, useState } from "react";
import {
  Host,
  DropdownMenu,
  DropdownMenuItem,
  Text,
  RNHostView,
} from "@expo/ui/jetpack-compose";
import { Pressable } from "react-native";
import {
  Copy,
  Edit3,
  FileText,
  Image as ImageIcon,
  Info,
  MessageSquare,
  MoreVertical,
  RefreshCw,
  Share2,
  Trash2,
} from "lucide-react-native";
import { useTheme } from "@/hooks/use-theme";
import * as Haptics from "@/lib/haptics";
import type { MediaItem } from "@/lib/types/notes";
import { OptionSheet, type SheetAction } from "@/components/ui/option-sheet";
import { NewBadge } from "@/components/ui/new-badge";
import { useFeatureSheet } from "@/lib/settings/feature-discovery-store";
import { retrySingleMediaUpload } from "@/lib/media/upload-service";
import { toast } from "@/lib/toast";
import  * as Sharing from "expo-sharing";

export interface MediaOptionsDropdownProps {
  variant?: "sheet" | "dropdown";
  item: MediaItem | null; 
  isExpanded?: boolean;
  setIsExpanded?: (open: boolean) => void;
  visible?: boolean;
  onDismiss?: () => void;
  customTrigger?: React.ReactNode;
  iconStyle?: {
    size?: number;
    className?: string;
    color?: string;
  };
  onEditCaption?: (item: MediaItem) => void;
  onShowInfo?: (item: MediaItem) => void;
  onSetAsBackground?: (item: MediaItem) => void;
  onOpenNote?: (item: MediaItem) => void;
  onCopyUrl?: (item: MediaItem) => void;
  onAskAgent?: (item: MediaItem) => void;
  onShare?: (item: MediaItem) => void;
  showShare?: boolean;
  onRemove?: (id: string) => void;
}

export const MediaOptionsDropdown = React.memo(function MediaOptionsDropdown({
  variant = "dropdown",
  item,
  setIsExpanded,
  onDismiss,
  customTrigger,
  iconStyle = {},
  onEditCaption,
  onShowInfo,
  onSetAsBackground,
  onOpenNote,
  onCopyUrl,
  onAskAgent,
  onShare,
  showShare = true,
  onRemove,
}: MediaOptionsDropdownProps) {
  const colors = useTheme();
  const { triggerFeature } = useFeatureSheet();
  const [isLocalExpanded, setIsLocalExpanded] = useState(false);

  const isOpen = useMemo(() => {
    return isLocalExpanded;
  }, [isLocalExpanded]);

  const toggle = useCallback(() => {
    const next = !isOpen;
    if (setIsExpanded) {
      setIsExpanded(next);
    } else {
      setIsLocalExpanded(next);
    }
  }, [isOpen, setIsExpanded]);

  const close = useCallback(() => {
    if (onDismiss) onDismiss();
    if (setIsExpanded) setIsExpanded(false);
    setIsLocalExpanded(false);
  }, [onDismiss, setIsExpanded]);

  const {
    className = "px-1 py-2 items-center justify-center rounded-full bg-black/60",
    size = 19,
    color = "#ffffff",
  } = iconStyle;

  const handleShare = useCallback(async () => {
    if (!item) return;
    if (onShare) {
      onShare(item);
    } else if(item.localUri) {
      const isAvailable = await Sharing.isAvailableAsync();
      if (isAvailable) {
        await Sharing.shareAsync(item.localUri, {
          dialogTitle: item.name || "Share media",
        });
      } else {
        toast.info("Sharing not available on this device");
      }
    }
  }, [item, onShare]);

  const handleRetryUpload = useCallback(() => {
    if (!item) return;
    Haptics.selectionAsync();
    void retrySingleMediaUpload(item.id);
  }, [item]);

  const handleRemove = useCallback(() => {
    if (!item) return;
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
    onRemove?.(item.id);
  }, [item, onRemove]);

  if (!item) return null;

  const actions: SheetAction[] = [
    {
      label: item.caption ? "Edit Caption" : "Add Caption",
      icon: <Edit3 size={18} color={colors.text} />,
      visible: !!onEditCaption,
      onPress: () => {
        close();
        onEditCaption?.(item);
      },
    },
    {
      label: "Open Note",
      icon: <FileText size={18} color={colors.text} />,
      badge: <NewBadge featureId="media_open_note" />,
      visible: !!onOpenNote,
      onPress: () => {
        close();
        onOpenNote?.(item);
        triggerFeature("media_open_note");
      },
    },
    {
      label: "Set as...",
      icon: <ImageIcon size={18} color={colors.text} />,
      badge: <NewBadge featureId="media_set_background" />,
      visible: item.mediaType === "image" && !!onSetAsBackground,
      onPress: () => {
        close();
        onSetAsBackground?.(item);
        triggerFeature("media_set_background");
      },
    },
    {
      label: "Copy Link",
      icon: <Copy size={18} color={colors.text} />,
      visible: !!onCopyUrl && !!item.url,
      onPress: () => {
        close();
        onCopyUrl?.(item);
      },
    },
    {
      label: "Ask iKeen",
      icon: <MessageSquare size={18} color={colors.text} />,
      visible: !!onAskAgent,
      onPress: () => {
        close();
        onAskAgent?.(item);
      },
    },
    {
      label: "File Info",
      icon: <Info size={18} color={colors.text} />,
      visible: !!onShowInfo,
      onPress: () => {
        close();
        onShowInfo?.(item);
      },
    },
    {
      label: "Share",
      icon: <Share2 size={18} color={colors.text} />,
      visible: showShare,
      onPress: () => {
        close();
        handleShare();
      },
    },
    {
      label: "Retry Upload",
      icon: <RefreshCw size={18} color={colors.primary} />,
      color: colors.primary,
      visible: !item.url,
      onPress: () => {
        close();
        handleRetryUpload();
      },
    },
    {
      label: "Delete",
      icon: <Trash2 size={18} color="#ef4444" />,
      color: "#ef4444",
      visible: !!onRemove,
      onPress: () => {
        close();
        handleRemove();
      },
    },
  ];

  const trigger = (
    <Pressable
      onPress={(e) => {
        e?.stopPropagation?.();
        Haptics.selectionAsync();
        toggle();
      }}
      hitSlop={8}
      accessibilityRole="button"
      accessibilityLabel="Media options"
      className={className}>
      {customTrigger || <MoreVertical size={size} color={color} />}
    </Pressable>
  );

  // Variant = "sheet"
  if (variant === "sheet") {
    return (
      <>
        {trigger}
        <OptionSheet
          isPresented={isOpen}
          onDismiss={close}
          title={item.name || "Media Options"}
          actions={actions}
        />
      </>
    );
  }

  // Variant = "dropdown" (Native @expo/ui Jetpack Compose DropdownMenu)
  const visibleActions = actions.filter((a) => a.visible !== false);

  return (
    <Host matchContents colorScheme={colors.colorScheme}>
      <DropdownMenu
        expanded={isOpen}
        onDismissRequest={close}
        color={colors.card}>
        <DropdownMenu.Trigger>
          <RNHostView matchContents>{trigger}</RNHostView>
        </DropdownMenu.Trigger>

        <DropdownMenu.Items>
          {visibleActions.map((action) => (
            <DropdownMenuItem key={action.label} onClick={action.onPress}>
              <DropdownMenuItem.LeadingIcon>
                <RNHostView matchContents>
                  {action.icon as React.ReactElement}
                </RNHostView>
              </DropdownMenuItem.LeadingIcon>
              <DropdownMenuItem.Text>
                <Text color={action.color ?? colors.text}>{action.label}</Text>
              </DropdownMenuItem.Text>
              {action.badge ? (
                <DropdownMenuItem.TrailingIcon>
                  <RNHostView matchContents>
                    {action.badge as React.ReactElement}
                  </RNHostView>
                </DropdownMenuItem.TrailingIcon>
              ) : null}
            </DropdownMenuItem>
          ))}
        </DropdownMenu.Items>
      </DropdownMenu>
    </Host>
  );
});
