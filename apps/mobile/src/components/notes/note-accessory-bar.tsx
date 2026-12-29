import React, { useCallback, useEffect, useState } from "react";
import {
  Keyboard,
  Pressable,
  ScrollView,
  Text,
  View,
  ActivityIndicator,
} from "react-native";
import * as Haptics from "@/lib/haptics";
import {
  Bold,
  CheckSquare,
  Code,
  Heading2,
  Italic,
  List,
  CheckCheck,
  Palette,
  Pencil,
  Quote,
  Redo2,
  Share2,
  Plus,
  LetterText,
  Tag,
  Undo2,
  X,
} from "lucide-react-native";
import { useTheme } from "@/hooks/use-theme";
import { useKeyboardGradualAnimation } from "@/hooks/use-gradual-animation";
import {
  redoActiveMarkdownEditor,
  subscribeActiveEditorHistory,
  undoActiveMarkdownEditor,
  type EditorHistoryState,
  type MarkdownFormatAction,
} from "@/components/markdown";
import { AnimatedEntryView } from "../ui/animated";
import { Card } from "../ui/card";
import { NewBadge } from "../ui/new-badge";
import { useFeatureSheet } from "@/lib/settings/feature-discovery-store";
import { NotesEditorToolbarBlocks } from "./editor-toolbar-blocks";

interface NoteAccessoryBarProps {
  onFormat: (action: MarkdownFormatAction) => void;
  onOpenTagPrompt?: () => void;
  onOpenBackground?: () => void;
  onDismiss?: () => void;
  isSaving: boolean;
}

interface NoteMinimalToolbarProps {
  onStartEditing: () => void;
  wordCount?: number;
  onShare?: () => void;
  isPinned?: boolean;
  onTogglePin?: () => void;
  onOpenBlockSheet?: () => void;
}

interface NoteBottomToolBarProps
  extends NoteMinimalToolbarProps, NoteAccessoryBarProps {
  isEditing: boolean;
  onAddTextBlock?: () => void;
  onAddCheckboxBlock?: () => void;
  onAddMedia?: () => void;
  onTakePhoto?: () => void;
  onRecordAudio?: () => void;
  onAttachFile?: () => void;
}

type ToolbarMode = "default" | "text";

export const NoteBottomToolBar = React.memo(function NoteBottomToolBar({
  onFormat,
  onOpenTagPrompt,
  onOpenBackground,
  onDismiss,
  isSaving,
  onStartEditing,
  isPinned,
  isEditing,
  onShare,
  onTogglePin,
  wordCount,
  onAddTextBlock,
  onAddCheckboxBlock,
  onAddMedia,
  onTakePhoto,
  onRecordAudio,
  onAttachFile,
}: NoteBottomToolBarProps) {
  const { isVisible } = useKeyboardGradualAnimation();

  const [mode, setMode] = useState<ToolbarMode>("default");
  const [isBlockSheetOpen, setIsBlockSheetOpen] = useState(false);

  const renderMode = useCallback(() => {
    switch (mode) {
      case "text":
        return (
          <ToolbarModeEditText
            onFormat={onFormat}
            setMode={(m) => setMode(m)}
            isSaving={isSaving}
          />
        );

      case "default":
      default:
        return (
          <ToolbarModeDefault
            setMode={(m) => setMode(m)}
            onOpenTagPrompt={onOpenTagPrompt}
            onOpenBackground={onOpenBackground}
            onDismiss={onDismiss}
            onOpenBlockSheet={() => setIsBlockSheetOpen(true)}
            isSaving={isSaving}
          />
        );
    }
  }, [isSaving, mode, onDismiss, onFormat, onOpenBackground, onOpenTagPrompt]);

  return (
    <>
      <View className="w-full items-center justify-center pointer-events-box-none">
        {isEditing ? (
          <View
            className={`flex-row items-center border border-border px-2 bg-background-element${!isVisible ? " pb-safe-offset-2" : ""}`}>
            {renderMode()}
          </View>
        ) : (
          <NoteMinimalToolbar
            wordCount={wordCount}
            onStartEditing={onStartEditing}
            onShare={onShare}
            isPinned={isPinned}
            onTogglePin={onTogglePin}
            onOpenBlockSheet={() => setIsBlockSheetOpen(true)}
          />
        )}
      </View>

      {isBlockSheetOpen && (
        <NotesEditorToolbarBlocks
          isSheetOpen={isBlockSheetOpen}
          onDismiss={() => setIsBlockSheetOpen(false)}
          onAddCheckboxBlock={onAddCheckboxBlock}
          onAddMedia={onAddMedia}
          onAddTextBlock={onAddTextBlock}
          onTakePhoto={onTakePhoto}
          onRecordAudio={onRecordAudio}
          onAttachFile={onAttachFile}
        />
      )}
    </>
  );
});

type ToolbarModeDefaultProps = Omit<NoteAccessoryBarProps, "onFormat"> & {
  setMode: (m: ToolbarMode) => void;
  onOpenBlockSheet: () => void;
};
export const ToolbarModeDefault = React.memo(function NoteAccessoryBar({
  onOpenTagPrompt,
  onOpenBackground,
  onDismiss,
  setMode,
  onOpenBlockSheet,
  isSaving,
}: ToolbarModeDefaultProps) {
  const colors = useTheme();
  const [history, setHistory] = useState<EditorHistoryState>({
    canUndo: false,
    canRedo: false,
  });

  const { triggerFeature } = useFeatureSheet();

  useEffect(() => subscribeActiveEditorHistory(setHistory), []);

  const handleTagAction = () => {
    Haptics.selectionAsync();
    onOpenTagPrompt?.();
  };

  const handleBackgroundAction = () => {
    Haptics.selectionAsync();
    onOpenBackground?.();
    triggerFeature("note_background");
  };

  const handleUndo = () => {
    if (!history.canUndo) return;
    Haptics.selectionAsync();
    undoActiveMarkdownEditor();
  };

  const handleRedo = () => {
    if (!history.canRedo) return;
    Haptics.selectionAsync();
    redoActiveMarkdownEditor();
  };

  const handleDismiss = () => {
    Keyboard.dismiss();
    onDismiss?.();
  };

  return (
    <AnimatedEntryView className="w-full flex-row items-center justify-between">
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerClassName="items-center gap-2 px-1"
        keyboardShouldPersistTaps="always">
        {/* Add Block Sheet Trigger */}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Add block"
          onPress={() => onOpenBlockSheet()}>
          <Card className="bg-primary rounded-xl size-10 items-center justify-center">
            <Plus size={20} color="#ffffff" />
          </Card>
        </Pressable>

        {/* Text Formatting */}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Text formatting"
          className="p-2 rounded-lg justify-center items-center active:opacity-70 size-10"
          onPress={() => setMode("text")}>
          <LetterText size={20} color={colors.text} />
        </Pressable>

        {/* Note Background */}
        {onOpenBackground && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Change note background"
            className="relative p-2 rounded-lg justify-center items-center active:opacity-70 size-10"
            onPress={handleBackgroundAction}>
            <Palette size={20} color={colors.text} />
            <NewBadge featureId="note_background" compact isAbsolute />
          </Pressable>
        )}

        {/* Add Tag */}
        {onOpenTagPrompt && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Add tag"
            className="p-2 rounded-lg justify-center items-center active:opacity-70 size-10"
            onPress={handleTagAction}>
            <Tag size={19} color={colors.text} />
          </Pressable>
        )}
      </ScrollView>

      {/* Right Cluster: Undo, Redo, Done */}
      <View className="flex-row items-center gap-0.5">
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Undo"
          disabled={!history.canUndo}
          onPress={handleUndo}
          hitSlop={6}
          className={`p-2 rounded-lg justify-center items-center size-9 ${
            history.canUndo ? "active:opacity-70" : "opacity-35"
          }`}>
          <Undo2
            size={18}
            color={history.canUndo ? colors.text : colors.textSecondary}
          />
        </Pressable>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Redo"
          disabled={!history.canRedo}
          onPress={handleRedo}
          hitSlop={6}
          className={`p-2 rounded-lg justify-center items-center size-9 ${
            history.canRedo ? "active:opacity-70" : "opacity-35"
          }`}>
          <Redo2
            size={18}
            color={history.canRedo ? colors.text : colors.textSecondary}
          />
        </Pressable>

        {/* Done Button */}
        {isSaving ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Saving note"
            className="px-3 py-2 justify-center items-center active:opacity-70 size-10"
            onPress={handleDismiss}>
            <ActivityIndicator size="small" color={colors.border} />
          </Pressable>
        ) : (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Done editing"
            className="px-3 py-2 justify-center items-center active:opacity-70 size-10"
            onPress={handleDismiss}>
            <CheckCheck size={24} color={colors.primary} />
          </Pressable>
        )}
      </View>
    </AnimatedEntryView>
  );
});

type ToolbarModeEditTextProps = Omit<
  NoteAccessoryBarProps,
  "onDismiss" | "onOpenTagPrompt"
> & {
  setMode: (m: ToolbarMode) => void;
};
export const ToolbarModeEditText = React.memo(function NoteAccessoryBar({
  onFormat,
  setMode,
}: ToolbarModeEditTextProps) {
  const colors = useTheme();
  const [showHeadingPicker, setShowHeadingPicker] = useState(false);

  const handleAction = (action: MarkdownFormatAction) => {
    onFormat(action);
  };

  const handleSelectHeading = (level: "h1" | "h2" | "h3" | "h4") => {
    Haptics.selectionAsync();
    onFormat(level);
    setShowHeadingPicker(false);
  };

  return (
    <AnimatedEntryView className="w-full flex-row items-center justify-between">
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerClassName="items-center gap-3 px-1"
        keyboardShouldPersistTaps="always">
        {/* Checklist */}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Insert checklist item"
          className="p-2 rounded-lg justify-center items-center active:opacity-70 size-10"
          onPress={() => handleAction("checklist")}>
          <CheckSquare size={18} color={colors.text} />
        </Pressable>

        {/* Bullet List */}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Insert bullet list"
          className="p-2 rounded-lg justify-center items-center active:opacity-70 size-10"
          onPress={() => handleAction("list")}>
          <List size={18} color={colors.text} />
        </Pressable>

        {/* Heading (Tap = H2, Long-press = inline H1–H4) */}
        {showHeadingPicker ? (
          <View className="flex-row items-center gap-1 bg-card border border-border rounded-xl px-1 py-0.5">
            {(["h1", "h2", "h3", "h4"] as const).map((level) => (
              <Pressable
                key={level}
                accessibilityRole="button"
                accessibilityLabel={`Insert ${level.toUpperCase()}`}
                className="px-2.5 h-8 rounded-lg items-center justify-center active:bg-background-element"
                onPress={() => handleSelectHeading(level)}>
                <Text className="text-xs font-bold text-text">
                  {level.toUpperCase()}
                </Text>
              </Pressable>
            ))}
          </View>
        ) : (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Insert heading 2 (long press for H1–H4)"
            className="p-2 rounded-lg justify-center items-center active:opacity-70 size-10"
            onPress={() => handleAction("h2")}
            onLongPress={() => {
              Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
              setShowHeadingPicker(true);
            }}>
            <Heading2 size={18} color={colors.text} />
          </Pressable>
        )}

        {/* Bold */}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Insert bold"
          className="p-2 rounded-lg justify-center items-center active:opacity-70 size-10"
          onPress={() => handleAction("bold")}>
          <Bold size={18} color={colors.text} />
        </Pressable>

        {/* Italic */}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Insert italic"
          className="p-2 rounded-lg justify-center items-center active:opacity-70 size-10"
          onPress={() => handleAction("italic")}>
          <Italic size={18} color={colors.text} />
        </Pressable>

        {/* Code / Codeblock */}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Insert code"
          className="p-2 rounded-lg justify-center items-center active:opacity-70 size-10"
          onPress={() => handleAction("code")}>
          <Code size={18} color={colors.text} />
        </Pressable>

        {/* Blockquote */}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Insert quote"
          className="p-2 rounded-lg justify-center items-center active:opacity-70 size-10"
          onPress={() => handleAction("quote")}>
          <Quote size={18} color={colors.text} />
        </Pressable>
      </ScrollView>

      {/* Close Mode Button */}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Done editing"
        className="px-3 py-2 justify-center items-center active:opacity-70 size-10"
        onPress={() => {
          setShowHeadingPicker(false);
          setMode("default");
        }}>
        <X size={24} color={colors.textSecondary} />
      </Pressable>
    </AnimatedEntryView>
  );
});

/**
 * Minimal toolbar rendered when the user is in View Mode.
 * Clean, non-intrusive bottom pill showing note stats and a quick edit action.
 */
export const NoteMinimalToolbar = React.memo(function NoteMinimalToolbar({
  onStartEditing,
  wordCount = 0,
  onShare,
  onOpenBlockSheet,
}: NoteMinimalToolbarProps) {
  const colors = useTheme();
  const { isVisible } = useKeyboardGradualAnimation();

  return (
    <AnimatedEntryView className="absolute bottom-safe-offset-2 flex-1 flex-row items-center justify-between">
      <View
        className={`items-center justify-center w-full${!isVisible ? " pb-safe-offset-2" : ""}`}>
        <View className="h-12 flex-row items-center justify-between border border-border/70 rounded-full px-3.5 bg-card/95 shadow-sm gap-3">
          {/* Left: Quick Add '+' trigger */}
          {onOpenBlockSheet && (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Add block or attachment"
              className="w-8 h-8 rounded-full bg-primary/10 items-center justify-center active:opacity-75"
              onPress={() => {
                Haptics.selectionAsync();
                onOpenBlockSheet();
              }}
              hitSlop={6}>
              <Plus size={16} color={colors.primary} />
            </Pressable>
          )}

          {/* Center: Word count badge */}
          <Text className="text-xs font-mono text-text-secondary">
            {wordCount} {wordCount === 1 ? "word" : "words"}
          </Text>

          {/* Right: Quick actions */}
          <View className="flex-row items-center gap-2">
            {onShare ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Share note"
                className="p-2 rounded-full justify-center items-center active:opacity-70 size-9"
                onPress={onShare}
                hitSlop={8}>
                <Share2 size={16} color={colors.textSecondary} />
              </Pressable>
            ) : null}

            {/* Quick Edit CTA Button */}
            <Pressable
              className="flex-row items-center gap-1.5 px-3 py-1.5 rounded-full bg-primary active:opacity-90"
              onPress={() => {
                Haptics.selectionAsync();
                onStartEditing();
              }}>
              <Pencil size={13} color="#ffffff" />
              <Text className="text-xs font-semibold text-white">Edit</Text>
            </Pressable>
          </View>
        </View>
      </View>
    </AnimatedEntryView>
  );
});
