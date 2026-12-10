import React, { useState, useMemo, useCallback } from "react";
import {
  View,
  Text,
  TextInput,
  Pressable,
  FlatList,
  Image,
  ActivityIndicator,
  Switch,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
} from "react-native";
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
import {
  createDefaultMediaBlockInput,
  createDefaultTextBlockInput,
} from "@/components/notes/blocks/block-factories";
import { saveAssetToSandbox } from "@/lib/media/file-system";
import {
  inferMediaType,
  mediaTypeToSandboxCategory,
} from "@/lib/media/pickers";
import { useSettingsStore } from "@/lib/settings/settings-store";
import type {
  MediaItem,
  NoteBlock,
  NoteSelect as Note,
  NoteWithBlocks,
} from "@/lib/types/notes";
import type {
  ResolvedSharePayload,
  SharePayload,
} from "expo-sharing";
import { router } from "expo-router";
import * as Haptics from "@/lib/haptics";
import * as Crypto from "expo-crypto";
import Toast from "react-native-toast-message";
import {
  Search,
  StickyNote,
  FileText,
  Image as ImageIcon,
  Link,
  Plus,
  X,
  File,
  ChevronRight,
  Music,
  Sparkles,
} from "lucide-react-native";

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

  const [noteTitle, setNoteTitle] = useState(initialTitle);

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

  const processSharedMediaFiles = useCallback(async (): Promise<MediaItem[]> => {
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
        console.warn("[ShareTarget] Failed to save shared file to sandbox:", err);
      }
    }

    return items;
  }, [shareData.files]);

  const appendShareDataToNote = useCallback(
    async (targetNote: Note | NoteWithBlocks, asBlock: boolean) => {
      const textContent = shareData.text || shareData.webUrl || "";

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
    [
      processSharedMediaFiles,
      shareData.files.length,
      shareData.text,
      shareData.webUrl,
    ],
  );

  const isBusy =
    isSubmitting || (shareData.files.length > 0 && isResolvingFiles);

  const handleCreateNewNote = async () => {
    if (isBusy) return;
    setIsSubmitting(true);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);

    try {
      const textContent = shareData.text || shareData.webUrl || "";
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

  const handleSelectExistingNote = async (targetNote: Note | NoteWithBlocks) => {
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

  const displaySnippet = shareData.text || shareData.webUrl;
  const imageFiles = shareData.files.filter(
    (f) => inferMediaType(f.mimeType, f.fileName || f.uri) === "image",
  );
  const audioFiles = shareData.files.filter(
    (f) => inferMediaType(f.mimeType, f.fileName || f.uri) === "audio",
  );
  const otherFiles = shareData.files.filter(
    (f) => inferMediaType(f.mimeType, f.fileName || f.uri) === "file",
  );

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
      return audioFiles.length === 1 ? "Audio" : `${audioFiles.length} Audio Files`;
    }
    if (otherFiles.length > 0) {
      return otherFiles.length === 1 ? "File" : `${otherFiles.length} Files`;
    }
    if (shareData.type === "weburl") return "Link";
    return "Text";
  })();

  const renderNoteItem = ({ item }: { item: Note | NoteWithBlocks }) => (
    <Pressable
      onPress={() => handleSelectExistingNote(item)}
      disabled={isBusy}
      className="flex-row items-center gap-3 px-3.5 py-3 rounded-2xl bg-card/70 border border-border/60 mb-2 active:opacity-75">
      <View className="w-9 h-9 rounded-xl bg-background-element items-center justify-center">
        <FileText size={16} color={colors.textSecondary} />
      </View>
      <View className="flex-1 min-w-0">
        <Text
          numberOfLines={1}
          className="text-sm font-semibold text-text">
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
      className="flex-1 bg-background pt-safe pb-safe">
      {/* Header */}
      <View className="flex-row items-center justify-between px-4 py-3 border-b border-border/50">
        <View className="flex-row items-center gap-2">
          <Sparkles size={16} color={colors.primary} />
          <Text className="text-base font-bold text-text tracking-tight">
            Save to iKeen
          </Text>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Close share screen"
          onPress={onClose}
          hitSlop={8}
          className="w-8 h-8 rounded-full bg-background-element items-center justify-center active:opacity-75">
          <X size={17} color={colors.text} />
        </Pressable>
      </View>

      <View className="flex-1 px-4 pt-3.5 gap-3">
        {/* Compact Incoming Content Preview Card */}
        <View className="rounded-2xl bg-card border border-border/70 p-3.5 gap-2.5">
          <View className="flex-row items-center justify-between">
            <View className="flex-row items-center gap-2">
              {renderTypeIcon()}
              <Text className="text-xs font-semibold text-text-secondary">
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

          {displaySnippet ? (
            <Text
              numberOfLines={2}
              className="text-xs text-text leading-relaxed">
              {displaySnippet}
            </Text>
          ) : null}

          {imageFiles.length > 0 && (
            <View className="flex-row items-center gap-2">
              {imageFiles.slice(0, 4).map((f, idx) => (
                <Image
                  key={`${f.uri}-${idx}`}
                  source={{ uri: f.uri }}
                  style={{ width: 56, height: 56, borderRadius: 10 }}
                  resizeMode="cover"
                />
              ))}
              {imageFiles.length > 4 && (
                <View className="w-14 h-14 rounded-[10px] bg-background-element items-center justify-center">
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

        {/* Create New Note Toggle Row */}
        <View className="flex-row items-center justify-between px-4 py-3 rounded-2xl bg-card border border-border/70">
          <View className="flex-row items-center gap-3 flex-1 pr-3">
            <View className="w-9 h-9 rounded-xl bg-primary/10 items-center justify-center">
              <Plus size={18} color={colors.primary} />
            </View>
            <View className="flex-1">
              <Text className="text-sm font-semibold text-text">
                Create new note
              </Text>
              <Text className="text-xs text-text-secondary">
                {isCreateNew
                  ? "Give your new note a title below"
                  : "Toggle on to create a brand-new note"}
              </Text>
            </View>
          </View>
          <Switch
            value={isCreateNew}
            onValueChange={(val) => {
              Haptics.selectionAsync();
              setIsCreateNew(val);
            }}
            trackColor={{ false: colors.border, true: colors.primary }}
            thumbColor="#ffffff"
          />
        </View>

        {/* MODE A: Create New Note */}
        {isCreateNew ? (
          <ScrollView
            className="flex-1"
            keyboardShouldPersistTaps="handled"
            contentContainerClassName="gap-4 pt-1 pb-6">
            <View className="gap-1.5">
              <Text className="text-xs font-semibold text-text-secondary ml-1">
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
              className={`h-12 rounded-2xl bg-primary flex-row items-center justify-center gap-2 active:opacity-90 ${
                isBusy ? "opacity-60" : ""
              }`}>
              {isBusy ? (
                <ActivityIndicator size="small" color="#ffffff" />
              ) : (
                <>
                  <Plus size={18} color="#ffffff" />
                  <Text className="text-sm font-semibold text-white">
                    Create & Open Note
                  </Text>
                </>
              )}
            </Pressable>
          </ScrollView>
        ) : (
          /* MODE B (Default): Scratchpad first, then searchable notes list */
          <View className="flex-1 gap-2.5">
            {/* Featured Scratchpad Card */}
            <Pressable
              onPress={handleSaveToScratchpad}
              disabled={isBusy}
              className="flex-row items-center gap-3 px-4 py-3.5 rounded-2xl bg-primary/10 border border-primary/30 active:opacity-80">
              <View className="w-10 h-10 rounded-xl bg-primary/15 items-center justify-center">
                <StickyNote size={19} color={colors.primary} />
              </View>
              <View className="flex-1 min-w-0">
                <Text className="text-sm font-bold text-text">
                  {scratchpadNote?.title || "Scratchpad"}
                </Text>
                <Text className="text-xs text-text-secondary mt-0.5">
                  Tap to append directly to your quick Scratchpad
                </Text>
              </View>
              {isSubmitting ? (
                <ActivityIndicator size="small" color={colors.primary} />
              ) : (
                <ChevronRight size={17} color={colors.primary} />
              )}
            </Pressable>

            {/* Subtle Inline Controls: Search + Add as separate block */}
            <View className="flex-row items-center justify-between px-1">
              <Text className="text-xs font-semibold text-text-secondary">
                Your Notes
              </Text>
              <View className="flex-row items-center gap-2">
                <Text className="text-xs text-text-secondary">
                  Separate block
                </Text>
                <Switch
                  value={createAsBlock}
                  onValueChange={(val) => {
                    Haptics.selectionAsync();
                    setCreateAsBlock(val);
                  }}
                  trackColor={{ false: colors.border, true: colors.primary }}
                  thumbColor="#ffffff"
                  style={{ transform: [{ scaleX: 0.85 }, { scaleY: 0.85 }] }}
                />
              </View>
            </View>

            <View className="flex-row items-center h-10 px-3 rounded-xl bg-background-element border border-border/70 gap-2">
              <Search size={15} color={colors.textSecondary} />
              <TextInput
                value={search}
                onChangeText={setSearch}
                placeholder="Search notes…"
                placeholderTextColor={colors.textSecondary}
                className="flex-1 text-sm text-text"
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
            ) : filteredNotes.length === 0 ? (
              <View className="flex-1 items-center justify-center px-6">
                <Text className="text-xs text-text-secondary text-center">
                  {search.trim()
                    ? "No matching notes found."
                    : "No other notes yet — tap Scratchpad above or toggle Create new note."}
                </Text>
              </View>
            ) : (
              <FlatList
                data={filteredNotes}
                keyExtractor={(item) => item.id}
                renderItem={renderNoteItem}
                keyboardShouldPersistTaps="handled"
                showsVerticalScrollIndicator={false}
                contentContainerStyle={{ paddingBottom: 24 }}
              />
            )}
          </View>
        )}
      </View>
    </KeyboardAvoidingView>
  );
}
