import React, { useState, useMemo, useCallback } from "react";
import {
  View,
  Text,
  TextInput,
  Pressable,
  FlatList,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
} from "react-native";
import { Image } from "expo-image";
import { AppSwitch } from "@/components/ui/app-switch";
import { useTheme } from "@/hooks/use-theme";
import { useLiveNotes, createNote, updateNote } from "@/lib/queries/notes";
import {
  createScratchpadNote,
  resolveScratchpadNote,
} from "@/lib/queries/scratchpad";
import {
  createBlock,
  updateBlock,
  getNoteBlocks,
} from "@/lib/queries/note-blocks";
import { createReminder } from "@/lib/queries/reminders";
import { updateUserSettings } from "@/lib/queries/user-settings";
import {
  createDefaultMediaBlockInput,
  createDefaultTextBlockInput,
} from "@/components/notes/blocks/block-factories";
import { ReminderSheet } from "@/components/notes/reminder-sheet";
import { saveAssetToSandbox } from "@/lib/media/file-system";
import {
  inferMediaType,
  mediaTypeToSandboxCategory,
} from "@/lib/media/pickers";
import { useSettingsStore } from "@/lib/settings/settings-store";
import type { ReminderRepeat } from "@repo/types";
import type {
  MediaItem,
  NoteBlock,
  NoteSelect as Note,
  NoteWithBlocks,
} from "@/lib/types/notes";
import type { ResolvedSharePayload, SharePayload } from "expo-sharing";
import { router } from "expo-router";
import * as Haptics from "@/lib/haptics";
import * as Crypto from "expo-crypto";
import Toast from "react-native-toast-message";
import {
  Bell,
  Search,
  StickyNote,
  FileText,
  Image as ImageIcon,
  Link,
  Palette,
  Plus,
  Sparkles,
  X,
  File,
  ChevronLeft,
  ChevronRight,
  Music,
} from "lucide-react-native";
import { Card } from "../ui/card";
import { cn } from "@/lib/utils";
import { ThemedText } from "../ui/themed-text";

export interface IncomingShareFile {
  uri: string;
  mimeType?: string | null;
  fileName?: string | null;
  size?: number | null;
}

export interface NormalizedShareData {
  type: "text" | "weburl" | "media" | "file";
  text: string | null;
  webUrl: string | null;
  title?: string | null;
  files: IncomingShareFile[];
}

function isResolvedPayload(
  item: SharePayload | ResolvedSharePayload,
): item is ResolvedSharePayload {
  return "contentUri" in item;
}

export function normalizeIncomingShare(
  sharedPayloads: SharePayload[],
  resolvedPayloads: ResolvedSharePayload[],
): NormalizedShareData | null {
  // // DEMO
  // return {
  //   type: "text",
  //   text: "This is an example",
  //   title: "Test title",
  //   webUrl: null,
  //   files: [],
  // };

  const source: (SharePayload | ResolvedSharePayload)[] =
    resolvedPayloads.length > 0 ? resolvedPayloads : sharedPayloads;
  if (!source || source.length === 0) return null;

  const textParts: string[] = [];
  let webUrl: string | null = null;
  let title: string | null = null;
  const files: IncomingShareFile[] = [];

  for (const item of source) {
    const resolved = isResolvedPayload(item) ? item : null;
    const shareType = item.shareType;

    if (shareType === "text" || shareType === "url") {
      const value = item.value?.trim();
      if (value) {
        textParts.push(value);
        if (shareType === "url" && !webUrl) {
          webUrl = resolved?.contentUri || value;
        } else if (!webUrl) {
          const urlMatch = value.match(/https?:\/\/[^\s]+/i);
          if (urlMatch) webUrl = urlMatch[0];
        }
      }
      if (resolved?.originalName && !title) {
        title = resolved.originalName;
      }
    } else {
      const rawUri = resolved?.contentUri || item.value;
      const uri =
        rawUri?.startsWith("file:/") && !rawUri.startsWith("file:///")
          ? rawUri.replace(/^file:\//, "file:///")
          : rawUri;
      if (uri) {
        files.push({
          uri,
          mimeType: resolved?.contentMimeType || item.mimeType || null,
          fileName: resolved?.originalName || null,
          size: resolved?.contentSize ?? null,
        });
      }
    }
  }

  const text = textParts.length > 0 ? textParts.join("\n\n") : null;
  if (!text && !webUrl && files.length === 0) return null;

  const hasMediaFiles =
    files.length > 0 &&
    files.every((f) => {
      const inferred = inferMediaType(f.mimeType, f.fileName || f.uri);
      return inferred === "image" || inferred === "audio";
    });

  const type: NormalizedShareData["type"] =
    files.length > 0
      ? hasMediaFiles
        ? "media"
        : "file"
      : webUrl
        ? "weburl"
        : "text";

  return {
    type,
    text,
    webUrl,
    title,
    files,
  };
}

export interface ShareTargetViewProps {
  shareData: NormalizedShareData;
  isResolvingFiles: boolean;
  onClose: () => void;
  onComplete: () => void;
}

export function ShareTargetView({
  shareData,
  isResolvingFiles,
  onClose,
  onComplete,
}: ShareTargetViewProps) {
  const colors = useTheme();
  const scratchpadNoteId = useSettingsStore((s) => s.scratchpadNoteId);
  const [isCreateNew, setIsCreateNew] = useState<boolean>(false);
  const [createAsBlock, setCreateAsBlock] = useState<boolean>(false);
  const [search, setSearch] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  const initialTitle = useMemo(() => {
    if (shareData.title) return shareData.title;
    if (shareData.webUrl) {
      try {
        const parsed = new URL(shareData.webUrl);
        return `Link: ${parsed.hostname}`;
      } catch {
        return "Shared Link";
      }
    }
    if (shareData.text) {
      const firstLine = shareData.text.trim().split("\n")[0]?.trim();
      return firstLine && firstLine.length > 0
        ? firstLine.slice(0, 40)
        : "Shared Note";
    }
    if (shareData.files.length > 0) {
      const first = shareData.files[0];
      return (
        first?.fileName ||
        (shareData.type === "media" ? "Shared Media" : "Shared File")
      );
    }
    return "Shared Note";
  }, [shareData]);

  const rawTextContent = shareData.text || shareData.webUrl || "";
  const imageFiles = shareData.files.filter(
    (f) => inferMediaType(f.mimeType, f.fileName || f.uri) === "image",
  );
  const audioFiles = shareData.files.filter(
    (f) => inferMediaType(f.mimeType, f.fileName || f.uri) === "audio",
  );
  const otherFiles = shareData.files.filter(
    (f) => inferMediaType(f.mimeType, f.fileName || f.uri) === "file",
  );
  const [textContent, setTextContent] = useState(rawTextContent);
  const [noteTitle, setNoteTitle] = useState(initialTitle);
  const [selectedNote, setSelectedNote] = useState<Note | NoteWithBlocks | undefined>();

  const { data: notes = [], isLoading } = useLiveNotes({
    includeArchived: true,
    includeDeleted: false,
    withBlocks: false,
  });

  const scratchpadNote = useMemo(
    () => resolveScratchpadNote(notes, scratchpadNoteId),
    [notes, scratchpadNoteId],
  );

  const filteredNotes = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) {
      return scratchpadNote
        ? notes.filter((n) => n.id !== scratchpadNote.id)
        : notes;
    }
    return notes.filter((n) => {
      const title = (n.title || "Untitled note").toLowerCase();
      const content = (n.content || "").toLowerCase();
      return title.includes(q) || content.includes(q);
    });
  }, [notes, scratchpadNote, search]);

  const handleFinish = useCallback(
    (
      targetNoteId: string,
      title: string,
      options?: { openScratchpad?: boolean },
    ) => {
      onComplete();
      Toast.show({
        type: "success",
        text1: options?.openScratchpad
          ? "Saved to Scratchpad"
          : "Saved to iKeen",
        text2: title || "Untitled Note",
      });
      if (options?.openScratchpad) {
        router.replace("/scratchpad");
      } else {
        router.replace({
          pathname: "/notes/[id]",
          params: { id: targetNoteId },
        });
      }
    },
    [onComplete],
  );

  const processSharedMediaFiles = useCallback(async (): Promise<
    MediaItem[]
  > => {
    if (shareData.files.length === 0) return [];

    const items: MediaItem[] = [];

    for (const file of shareData.files) {
      try {
        const mediaType = inferMediaType(
          file.mimeType,
          file.fileName || file.uri,
        );
        const category = mediaTypeToSandboxCategory(mediaType);

        const saved = await saveAssetToSandbox(
          file.uri,
          category,
          file.fileName ?? undefined,
        );

        items.push({
          id: Crypto.randomUUID(),
          mediaType,
          localUri: saved.localUri,
          name: saved.name,
          metadata: {
            size: saved.size ?? file.size ?? undefined,
            mimeType: file.mimeType ?? undefined,
          },
        });
      } catch (err) {
        console.warn(
          "[ShareTarget] Failed to save shared file to sandbox:",
          err,
        );
      }
    }

    return items;
  }, [shareData.files]);

  const appendShareDataToNote = useCallback(
    async (targetNote: Note | NoteWithBlocks, asBlock: boolean) => {
      if (shareData.files.length > 0) {
        const mediaItems = await processSharedMediaFiles();
        if (mediaItems.length > 0) {
          if (asBlock) {
            await createBlock(
              targetNote.id,
              createDefaultMediaBlockInput(mediaItems),
            );
          } else {
            const existingBlocks = await getNoteBlocks(targetNote.id);
            const existingMediaBlock = existingBlocks.find(
              (b): b is NoteBlock & { type: "media"; content: MediaItem[] } =>
                b.type === "media" && Array.isArray(b.content),
            );

            if (existingMediaBlock) {
              await updateBlock(existingMediaBlock.id, {
                content: [...existingMediaBlock.content, ...mediaItems],
              });
            } else {
              await createBlock(
                targetNote.id,
                createDefaultMediaBlockInput(mediaItems),
              );
            }
          }
        }
      }

      if (textContent) {
        if (asBlock) {
          const blockInput = createDefaultTextBlockInput();
          blockInput.content = textContent;
          await createBlock(targetNote.id, blockInput);
        } else {
          const nextContent = targetNote.content
            ? `${targetNote.content}\n\n${textContent}`
            : textContent;
          await updateNote(targetNote.id, { content: nextContent });
        }
      }
    },
    [processSharedMediaFiles, shareData.files.length, textContent],
  );

  const isBusy =
    isSubmitting || (shareData.files.length > 0 && isResolvingFiles);

  const handleCreateNewNote = async () => {
    if (isBusy) return;
    setIsSubmitting(true);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);

    try {
      const created = await createNote({
        title: noteTitle.trim() || initialTitle,
        content: textContent,
      });

      if (shareData.files.length > 0) {
        const mediaItems = await processSharedMediaFiles();
        if (mediaItems.length > 0) {
          await createBlock(
            created.id,
            createDefaultMediaBlockInput(mediaItems),
          );
        }
      }

      handleFinish(created.id, created.title);
    } catch (err) {
      console.error("[ShareTarget] Failed to create note:", err);
      Toast.show({
        type: "error",
        text1: "Error creating note",
        text2: "Please try again.",
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSelectExistingNote = async (
    targetNote: Note | NoteWithBlocks,
  ) => {
    if (isBusy) return;
    setIsSubmitting(true);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);

    try {
      await appendShareDataToNote(targetNote, createAsBlock);
      handleFinish(targetNote.id, targetNote.title);
    } catch (err) {
      console.error("[ShareTarget] Failed to update existing note:", err);
      Toast.show({
        type: "error",
        text1: "Error saving to note",
        text2: "Please try again.",
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const [isReminderSheetOpen, setIsReminderSheetOpen] = useState(false);

  const handleSaveToScratchpad = async () => {
    if (isBusy) return;
    setIsSubmitting(true);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);

    try {
      const targetNote = scratchpadNote ?? (await createScratchpadNote());
      await appendShareDataToNote(targetNote, createAsBlock);
      handleFinish(targetNote.id, targetNote.title || "Scratchpad", {
        openScratchpad: true,
      });
    } catch (err) {
      console.error("[ShareTarget] Failed to save to scratchpad:", err);
      Toast.show({
        type: "error",
        text1: "Error saving to Scratchpad",
        text2: "Please try again.",
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleAskAI = () => {
    if (isBusy) return;
    Haptics.selectionAsync();
    const contentSnippet = textContent.trim();
    const fileNames = shareData.files
      .map((f) => f.fileName || "attachment")
      .join(", ");
    const prompt = contentSnippet
      ? `Help me summarize and extract key takeaways from this:\n\n${contentSnippet}`
      : fileNames
        ? `Help me organize these shared files: ${fileNames}`
        : "Help me organize this shared item";

    onComplete();
    router.replace({
      pathname: "/agent",
      params: { prompt },
    });
  };

  const handleSaveWithReminder = async (
    dueAt: string,
    repeat: ReminderRepeat,
    repeatInterval?: number | null,
    maxRepeats?: number | null,
    reminderTitle?: string,
  ) => {
    if (isBusy) return;
    setIsSubmitting(true);
    setIsReminderSheetOpen(false);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);

    try {
      const created = await createNote({
        title: reminderTitle?.trim() || noteTitle.trim() || initialTitle,
        content: textContent,
      });

      if (shareData.files.length > 0) {
        const mediaItems = await processSharedMediaFiles();
        if (mediaItems.length > 0) {
          await createBlock(
            created.id,
            createDefaultMediaBlockInput(mediaItems),
          );
        }
      }

      await createReminder({
        noteId: created.id,
        title: reminderTitle?.trim() || created.title,
        dueAt,
        repeat,
        repeatInterval: repeatInterval ?? null,
        maxRepeats: maxRepeats ?? null,
      });

      handleFinish(created.id, created.title);
    } catch (err) {
      console.error("[ShareTarget] Failed to save with reminder:", err);
      Toast.show({
        type: "error",
        text1: "Error setting reminder",
        text2: "Please try again.",
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSetAsAppBackground = async () => {
    const file = imageFiles[0];
    if (isBusy || !file) return;
    setIsSubmitting(true);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);

    try {
      const saved = await saveAssetToSandbox(
        file.uri,
        "images",
        file.fileName ?? undefined,
      );
      await updateUserSettings({
        background: {
          type: "image",
          localUri: saved.localUri,
          opacity: 0.55,
        },
      });

      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      onComplete();
      Toast.show({
        type: "success",
        text1: "App background updated",
      });
      router.replace("/(drawer)/(tabs)/home");
    } catch (err) {
      console.error("[ShareTarget] Failed to set app background:", err);
      Toast.show({
        type: "error",
        text1: "Could not set background",
        text2: "Please try again.",
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const renderTypeIcon = () => {
    if (imageFiles.length > 0) {
      return <ImageIcon size={15} color={colors.primary} />;
    }
    if (audioFiles.length > 0) {
      return <Music size={15} color={colors.primary} />;
    }
    if (shareData.type === "weburl") {
      return <Link size={15} color={colors.primary} />;
    }
    if (otherFiles.length > 0) {
      return <File size={15} color={colors.primary} />;
    }
    return <FileText size={15} color={colors.primary} />;
  };

  const previewLabel = (() => {
    if (imageFiles.length > 0) {
      return imageFiles.length === 1 ? "Photo" : `${imageFiles.length} Photos`;
    }
    if (audioFiles.length > 0) {
      return audioFiles.length === 1
        ? "Audio"
        : `${audioFiles.length} Audio Files`;
    }
    if (otherFiles.length > 0) {
      return otherFiles.length === 1 ? "File" : `${otherFiles.length} Files`;
    }
    if (shareData.type === "weburl") return "Link";
    return "Edit Text";
  })();

  const renderNoteItem = ({ item }: { item: Note | NoteWithBlocks }) => (
    <Pressable
      // onPress={() => handleSelectExistingNote(item)}
      onPress={() => setSelectedNote(item)}
      disabled={isBusy}
      className={cn(
        "flex-row items-center gap-3 px-3.5 py-3 rounded-2xl bg-card/70 border border-border mb-2 active:opacity-75",
        selectedNote?.id === item.id && "border-primary/50 bg-primary/30",
      )}>
      <View className="size-9 rounded-xl bg-background-element items-center justify-center">
        <FileText size={16} color={colors.textSecondary} />
      </View>
      <View className="flex-1 min-w-0">
        <Text numberOfLines={1} className="text-sm font-semibold text-text">
          {item.title || "Untitled note"}
        </Text>
        {item.content ? (
          <Text
            numberOfLines={1}
            className="text-xs text-text-secondary mt-0.5">
            {item.content.replace(/\s+/g, " ").trim()}
          </Text>
        ) : (
          <Text className="text-xs text-text-secondary/60 mt-0.5">
            Empty note
          </Text>
        )}
      </View>
      <ChevronRight size={16} color={colors.textSecondary} />
    </Pressable>
  );

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === "ios" ? "padding" : undefined}
      className="flex-1 bg-background pb-safe">
      {/* Header */}
      <View className="pt-safe bg-background-element flex-row items-center justify-between px-4 py-3">
        <View className="flex-row items-center gap-2">
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Go back"
            onPress={onClose}
            hitSlop={8}
            className="size-9 rounded-full items-center justify-center active:opacity-70">
            <ChevronLeft size={22} color={colors.text} />
          </Pressable>
          <ThemedText type="subtitle">Save to iKeen</ThemedText>
        </View>
        {!isCreateNew ? (
          <View className="flex-row items-center gap-2">
            <Text className="text-xs font-medium text-text-secondary">
              New Block
            </Text>
            <AppSwitch
              value={createAsBlock}
              onValueChange={(val) => {
                Haptics.selectionAsync();
                setCreateAsBlock(val);
              }}
            />
          </View>
        ) : (
          <View className="w-9" />
        )}
      </View>

      <View className="flex-1 px-4 pt-3.5 gap-3">
        {/* Compact Incoming Content Preview Card */}
        <View
          className="rounded-2xl border border-border p-3.5 gap-2.5"
          style={{ borderCurve: "continuous" }}>
          <View className="flex-row items-center justify-between">
            <View className="flex-row items-center gap-2">
              {renderTypeIcon()}
              <Text className="text-sm font-semibold text-text-secondary">
                {previewLabel}
              </Text>
            </View>
            {isResolvingFiles && shareData.files.length > 0 && (
              <View className="flex-row items-center gap-1.5">
                <ActivityIndicator size="small" color={colors.primary} />
                <Text className="text-[11px] text-text-secondary">
                  Preparing…
                </Text>
              </View>
            )}
          </View>

          {textContent ? (
            <TextInput
              value={textContent}
              onChangeText={setTextContent}
              placeholder="Enter content"
              placeholderTextColor={colors.textSecondary}
              multiline
              scrollEnabled
              className="text-sm text-text max-h-28"
            />
          ) : null}

          {imageFiles.length > 0 && (
            <View className="flex-row items-center gap-2">
              {imageFiles.slice(0, 4).map((f, idx) => (
                <Image
                  key={`${f.uri}-${idx}`}
                  source={{ uri: f.uri }}
                  style={{
                    width: 56,
                    height: 56,
                    borderRadius: 10,
                  }}
                  contentFit="cover"
                />
              ))}
              {imageFiles.length > 4 && (
                <View
                  className="w-14 h-14 rounded-[10px] bg-background-element items-center justify-center"
                  style={{ borderCurve: "continuous" }}>
                  <Text className="text-xs font-semibold text-text-secondary">
                    +{imageFiles.length - 4}
                  </Text>
                </View>
              )}
            </View>
          )}

          {(audioFiles.length > 0 || otherFiles.length > 0) && (
            <Text
              numberOfLines={1}
              className="text-xs font-medium text-text-secondary">
              {[...audioFiles, ...otherFiles]
                .slice(0, 2)
                .map((f) => f.fileName || "Attachment")
                .join(", ")}
              {audioFiles.length + otherFiles.length > 2
                ? ` +${audioFiles.length + otherFiles.length - 2} more`
                : ""}
            </Text>
          )}
        </View>

        {/* Quick Action Cards Rail */}
        {!isCreateNew && (
          <ScrollView
            horizontal
            style={{ flexGrow: 0 }}
            showsHorizontalScrollIndicator={false}
            contentContainerClassName="gap-2.5 pr-1">
            {/* 1. New Note */}
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Create new note"
              disabled={isBusy}
              className="w-[144px] active:opacity-80"
              onPress={() => {
                Haptics.selectionAsync();
                setIsCreateNew(true);
              }}>
              <Card
                className="min-h-[112px] flex-col gap-2 px-3 py-3 rounded-2xl"
                style={{ borderCurve: "continuous" }}>
                <View className="size-9 border border-border rounded-xl bg-primary/10 items-center justify-center">
                  <Plus size={18} color={colors.primary} />
                </View>
                <Text className="text-sm font-semibold text-text">
                  New Note
                </Text>
                <Text
                  className="text-xs text-text-secondary leading-4"
                  numberOfLines={2}>
                  Create a brand-new note
                </Text>
              </Card>
            </Pressable>

            {/* 2. Scratchpad */}
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Append to Scratchpad"
              disabled={isBusy}
              className="w-[144px] active:opacity-80"
              onPress={handleSaveToScratchpad}>
              <Card
                className="min-h-[112px] flex-col gap-2 px-3 py-3 rounded-2xl"
                style={{ borderCurve: "continuous" }}>
                <View className="size-9 border border-border rounded-xl bg-primary/10 items-center justify-center">
                  <StickyNote size={18} color={colors.primary} />
                </View>
                <Text className="text-sm font-semibold text-text">
                  Scratchpad
                </Text>
                <Text
                  className="text-xs text-text-secondary leading-4"
                  numberOfLines={2}>
                  Append to quick Scratchpad
                </Text>
              </Card>
            </Pressable>

            {/* 3. Ask iKeen AI */}
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Ask iKeen AI"
              disabled={isBusy}
              className="w-[144px] active:opacity-80"
              onPress={handleAskAI}>
              <Card
                className="min-h-[112px] flex-col gap-2 px-3 py-3 rounded-2xl"
                style={{ borderCurve: "continuous" }}>
                <View className="size-9 border border-border rounded-xl bg-primary/10 items-center justify-center">
                  <Sparkles size={18} color={colors.primary} />
                </View>
                <Text className="text-sm font-semibold text-text">
                  Ask iKeen AI
                </Text>
                <Text
                  className="text-xs text-text-secondary leading-4"
                  numberOfLines={2}>
                  Summarize or extract tasks
                </Text>
              </Card>
            </Pressable>

            {/* 4. Remind Me */}
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Save with reminder"
              disabled={isBusy}
              className="w-[144px] active:opacity-80"
              onPress={() => {
                Haptics.selectionAsync();
                setIsReminderSheetOpen(true);
              }}>
              <Card
                className="min-h-[112px] flex-col gap-2 px-3 py-3 rounded-2xl"
                style={{ borderCurve: "continuous" }}>
                <View className="size-9 border border-border rounded-xl bg-primary/10 items-center justify-center">
                  <Bell size={18} color={colors.primary} />
                </View>
                <Text className="text-sm font-semibold text-text">
                  Remind Me
                </Text>
                <Text
                  className="text-xs text-text-secondary leading-4"
                  numberOfLines={2}>
                  Save & set a follow-up
                </Text>
              </Card>
            </Pressable>

            {/* 5. Contextual: Set as App Background (single image share) */}
            {imageFiles.length === 1 && (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Set as App Background"
                disabled={isBusy}
                className="w-[144px] active:opacity-80"
                onPress={handleSetAsAppBackground}>
                <Card
                  className="min-h-[112px] flex-col gap-2 px-3 py-3 rounded-2xl"
                  style={{ borderCurve: "continuous" }}>
                  <View className="size-9 border border-border rounded-xl bg-primary/10 items-center justify-center">
                    <Palette size={18} color={colors.primary} />
                  </View>
                  <Text className="text-sm font-semibold text-text">
                    Background
                  </Text>
                  <Text
                    className="text-xs text-text-secondary leading-4"
                    numberOfLines={2}>
                    Set as app wallpaper
                  </Text>
                </Card>
              </Pressable>
            )}
          </ScrollView>
        )}

        {/* MODE A: Create New Note */}
        {isCreateNew ? (
          <ScrollView
            className="flex-1"
            keyboardShouldPersistTaps="handled"
            contentContainerClassName="gap-4 pt-1 pb-6">
            <View className="gap-1.5">
              <Text className="text-sm font-semibold text-text-secondary ml-1">
                Note Title
              </Text>
              <TextInput
                value={noteTitle}
                onChangeText={setNoteTitle}
                placeholder="Enter note title…"
                placeholderTextColor={colors.textSecondary}
                autoFocus
                className="h-12 px-4 rounded-2xl bg-card border border-border text-sm text-text"
              />
            </View>

            <Pressable
              onPress={handleCreateNewNote}
              disabled={isBusy}
              className={`h-12 rounded-2xl bg-primary flex-row items-center justify-center gap-2 ${
                isBusy ? "opacity-60" : ""
              }`}>
              {isBusy ? (
                <ActivityIndicator size="small" color="#ffffff" />
              ) : (
                <>
                  <Plus size={18} color="#ffffff" />
                  <Text className="text-sm font-semibold text-primary-foreground">
                    Create & Open Note
                  </Text>
                </>
              )}
            </Pressable>

            <Pressable
              onPress={() => setIsCreateNew(false)}
              className="h-12 rounded-2xl flex-row items-center justify-center gap-2 border border-border">
              <Text className="text-text text-sm font-semibold">Cancel</Text>
            </Pressable>
          </ScrollView>
        ) : (
          /* MODE B (Default): Searchable existing notes list */
          <View className="flex-1 gap-2.5">
            <Text className="text-sm font-semibold text-text-secondary px-1">
              Select Note
            </Text>

            <View className="flex-row items-center px-3 rounded-xl bg-background-element border border-border gap-2">
              <Search size={15} color={colors.textSecondary} />
              <TextInput
                value={search}
                onChangeText={setSearch}
                placeholder="Search notes…"
                placeholderTextColor={colors.textSecondary}
                className="flex-1 text-sm text-text h-10"
              />
              {search.length > 0 && (
                <Pressable onPress={() => setSearch("")} hitSlop={8}>
                  <X size={15} color={colors.textSecondary} />
                </Pressable>
              )}
            </View>

            {/* Notes List */}
            {isLoading ? (
              <View className="flex-1 items-center justify-center">
                <ActivityIndicator size="small" color={colors.primary} />
              </View>
            ) : (
              <FlatList
                data={filteredNotes}
                ListEmptyComponent={
                  <View className="flex-1 items-center justify-center px-6 py-8">
                    <Text className="text-xs text-text-secondary text-center">
                      {search.trim()
                        ? "No matching notes found."
                        : "No other notes yet — choose a quick action above."}
                    </Text>
                  </View>
                }
                keyExtractor={(item) => item.id}
                renderItem={renderNoteItem}
                keyboardShouldPersistTaps="handled"
                showsVerticalScrollIndicator={false}
                contentContainerStyle={{ paddingBottom: 24 }}
              />
            )}
          </View>
        )}

        {selectedNote && !isCreateNew && (
          <Pressable
            onPress={() => handleSelectExistingNote(selectedNote)}
            disabled={isBusy}
            className={cn(
              "h-12 rounded-2xl flex-row items-center justify-center gap-2 bg-primary active:opacity-85",
              isBusy && "opacity-60",
            )}
            style={{ borderCurve: "continuous" }}>
            {isBusy ? (
              <ActivityIndicator size="small" color="#ffffff" />
            ) : (
              <Text className="text-primary-foreground text-sm font-semibold">
                Continue
              </Text>
            )}
          </Pressable>
        )}
      </View>

      <ReminderSheet
        isPresented={isReminderSheetOpen}
        onDismiss={() => setIsReminderSheetOpen(false)}
        initialTitle={noteTitle.trim() || initialTitle}
        placeholderTitle="Reminder title…"
        onSave={handleSaveWithReminder}
      />
    </KeyboardAvoidingView>
  );
}
