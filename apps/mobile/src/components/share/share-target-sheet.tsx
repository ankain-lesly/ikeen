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
      const uri = rawUri?.startsWith("file:/") && !rawUri.startsWith("file:///")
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
      const mime = f.mimeType?.toLowerCase() ?? "";
      return mime.startsWith("image/") || mime.startsWith("video/");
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
  const [activeTab, setActiveTab] = useState<"create" | "update">("create");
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
        const mime = file.mimeType?.toLowerCase() ?? "";
        const isImage = mime.startsWith("image/");
        const isAudio = mime.startsWith("audio/");
        const category = isImage ? "images" : isAudio ? "audio" : "files";
        const mediaType: MediaItem["mediaType"] = isImage
          ? "image"
          : isAudio
            ? "audio"
            : "file";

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
    [processSharedMediaFiles, shareData.files.length, shareData.text, shareData.webUrl],
  );

  const isBusy = isSubmitting || (shareData.files.length > 0 && isResolvingFiles);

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
          await createBlock(created.id, createDefaultMediaBlockInput(mediaItems));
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
      await appendShareDataToNote(
        targetNote,
        activeTab === "update" ? createAsBlock : false,
      );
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

  const isMedia = shareData.type === "media" || shareData.type === "file";
  const displaySnippet = shareData.text || shareData.webUrl;
  const imageFiles = shareData.files.filter((f) =>
    f.mimeType?.toLowerCase().startsWith("image/"),
  );
  const nonImageFiles = shareData.files.filter(
    (f) => !f.mimeType?.toLowerCase().startsWith("image/"),
  );

  const compactSummary = (() => {
    if (displaySnippet) return displaySnippet.replace(/\s+/g, " ").trim();
    if (shareData.files.length > 0) {
      const firstName = shareData.files[0]?.fileName || "Attached file";
      return shareData.files.length > 1
        ? `${firstName} (+${shareData.files.length - 1} more)`
        : firstName;
    }
    return `Incoming ${shareData.type}`;
  })();

  const renderTypeIcon = () => {
    if (shareData.type === "media") {
      return <ImageIcon size={15} color={colors.primary} />;
    }
    if (shareData.type === "weburl") {
      return <Link size={15} color={colors.primary} />;
    }
    if (shareData.type === "file") {
      return <File size={15} color={colors.primary} />;
    }
    return <FileText size={15} color={colors.primary} />;
  };

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === "ios" ? "padding" : undefined}
      className="flex-1 bg-background pt-safe pb-safe">
      {/* Top Header */}
      <View className="flex-row items-center justify-between px-4 py-3 border-b border-border/60">
        <Text className="text-base font-semibold text-text">
          Share to iKeen
        </Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Close share screen"
          onPress={onClose}
          hitSlop={8}
          className="w-8 h-8 rounded-full bg-background-element items-center justify-center active:opacity-75">
          <X size={18} color={colors.text} />
        </Pressable>
      </View>

      <View className="flex-1 px-4 pt-3 gap-3">
        {/* Shared Asset Preview Card */}
        {activeTab === "update" ? (
          <View className="bg-background-element border border-border/80 rounded-xl px-3 py-2 flex-row items-center gap-2">
            {renderTypeIcon()}
            <Text
              numberOfLines={1}
              className="flex-1 text-xs font-medium text-text">
              {compactSummary}
            </Text>
          </View>
        ) : (
          <View className="bg-background-element border border-border/80 rounded-xl p-3 gap-2">
            <View className="flex-row items-center justify-between">
              <View className="flex-row items-center gap-2">
                {renderTypeIcon()}
                <Text className="text-xs font-semibold text-text-secondary uppercase tracking-wider">
                  Incoming {shareData.type}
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

            {displaySnippet && (
              <Text
                numberOfLines={3}
                className="text-xs font-mono text-text leading-relaxed">
                {displaySnippet}
              </Text>
            )}

            {imageFiles.length > 0 && (
              <View className="flex-row items-center gap-2 mt-1">
                {imageFiles.slice(0, 3).map((f, idx) => (
                  <Image
                    key={`${f.uri}-${idx}`}
                    source={{ uri: f.uri }}
                    style={{ width: 64, height: 64, borderRadius: 8 }}
                    resizeMode="cover"
                  />
                ))}
                {imageFiles.length > 3 && (
                  <Text className="text-xs font-medium text-text-secondary">
                    +{imageFiles.length - 3} more
                  </Text>
                )}
              </View>
            )}

            {nonImageFiles.length > 0 && (
              <Text numberOfLines={1} className="text-xs font-medium text-text">
                {nonImageFiles.length > 1
                  ? `${nonImageFiles[0]?.fileName || "Attached file"} (+${nonImageFiles.length - 1} more)`
                  : nonImageFiles[0]?.fileName || "Attached file"}
              </Text>
            )}
          </View>
        )}

        {/* Tab Switcher */}
        <View className="flex-row bg-background-element border border-border/80 rounded-xl p-1">
          <Pressable
            onPress={() => {
              Haptics.selectionAsync();
              setActiveTab("create");
            }}
            className={`flex-1 py-2 rounded-lg items-center justify-center ${
              activeTab === "create" ? "bg-primary" : "bg-transparent"
            }`}>
            <Text
              className={`text-xs font-semibold ${
                activeTab === "create"
                  ? "text-primary-foreground"
                  : "text-text-secondary"
              }`}>
              Create New Note
            </Text>
          </Pressable>

          <Pressable
            onPress={() => {
              Haptics.selectionAsync();
              setActiveTab("update");
            }}
            className={`flex-1 py-2 rounded-lg items-center justify-center ${
              activeTab === "update" ? "bg-primary" : "bg-transparent"
            }`}>
            <Text
              className={`text-xs font-semibold ${
                activeTab === "update"
                  ? "text-primary-foreground"
                  : "text-text-secondary"
              }`}>
              Add to Existing
            </Text>
          </Pressable>
        </View>

        {/* TAB 1: Create New Note */}
        {activeTab === "create" ? (
          <ScrollView
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
            contentContainerClassName="gap-3 pt-1 pb-6">
            <View className="gap-1.5">
              <Text className="text-xs font-semibold text-text-secondary">
                Note Title
              </Text>
              <TextInput
                value={noteTitle}
                onChangeText={setNoteTitle}
                placeholder="Note title..."
                placeholderTextColor={colors.textSecondary}
                className="bg-background-element border border-border/80 rounded-xl px-3 h-11 text-sm text-text font-medium"
              />
            </View>

            <Pressable
              onPress={handleCreateNewNote}
              disabled={isBusy}
              className="bg-primary h-11 rounded-xl items-center justify-center flex-row gap-2 active:opacity-85 mt-2">
              {isSubmitting ? (
                <ActivityIndicator size="small" color="#000000" />
              ) : (
                <Plus size={16} color="#000000" />
              )}
              <Text className="text-sm font-bold text-primary-foreground">
                {isSubmitting ? "Creating..." : "Save New Note"}
              </Text>
            </Pressable>

            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Save to Scratchpad"
              onPress={handleSaveToScratchpad}
              disabled={isBusy}
              className="h-11 rounded-xl border border-border/80 bg-background-element items-center justify-center flex-row gap-2 active:bg-background-selected">
              <StickyNote size={16} color={colors.primary} />
              <Text className="text-sm font-semibold text-text">
                Save to Scratchpad
              </Text>
            </Pressable>
          </ScrollView>
        ) : (
          /* TAB 2: Add to Existing Note */
          <View className="flex-1 gap-3 pt-1">
            {/* Separate Block Toggle */}
            <View className="flex-row items-center justify-between bg-background-element border border-border/80 rounded-xl p-3">
              <View className="flex-1 pr-3">
                <Text className="text-xs font-semibold text-text">
                  {isMedia
                    ? "Create new media block"
                    : "Create new text block"}
                </Text>
                <Text className="text-[11px] text-text-secondary mt-0.5">
                  {isMedia
                    ? createAsBlock
                      ? "Create a separate block for incoming files"
                      : "Append files into existing media block if found"
                    : createAsBlock
                      ? "Create a separate text block"
                      : "Append to note content body"}
                </Text>
              </View>
              <Switch
                value={createAsBlock}
                onValueChange={(val) => {
                  Haptics.selectionAsync();
                  setCreateAsBlock(val);
                }}
                trackColor={{
                  false: colors.border,
                  true: colors.primary,
                }}
              />
            </View>

            {/* Note Search Input */}
            <View className="flex-row items-center bg-background-element border border-border/80 rounded-xl px-3 h-10 gap-2">
              <Search size={15} color={colors.textSecondary} />
              <TextInput
                placeholder="Search note to update..."
                placeholderTextColor={colors.textSecondary}
                value={search}
                onChangeText={setSearch}
                className="flex-1 text-sm text-text font-normal"
                autoCorrect={false}
              />
              {search.length > 0 && (
                <Pressable onPress={() => setSearch("")} hitSlop={6}>
                  <X size={14} color={colors.textSecondary} />
                </Pressable>
              )}
            </View>

            {/* Note Picker List */}
            <FlatList
              className="flex-1"
              data={filteredNotes}
              keyExtractor={(item) => item.id}
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}
              contentContainerStyle={{ paddingBottom: 28, gap: 8 }}
              ListHeaderComponent={
                search.trim().length === 0 ? (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Save to Scratchpad"
                    onPress={handleSaveToScratchpad}
                    disabled={isBusy}
                    className="p-3 rounded-xl border border-primary/40 bg-primary/10 active:opacity-80 flex-row items-center justify-between">
                    <View className="flex-row items-center gap-3 flex-1 min-w-0 mr-2">
                      <View className="w-8 h-8 rounded-lg bg-background border border-primary/30 items-center justify-center shrink-0">
                        <StickyNote size={15} color={colors.primary} />
                      </View>
                      <View className="flex-1 min-w-0">
                        <Text
                          numberOfLines={1}
                          className="text-sm font-semibold text-text">
                          Scratchpad
                        </Text>
                        <Text
                          numberOfLines={1}
                          className="text-xs text-text-secondary mt-0.5">
                          {scratchpadNote
                            ? "Append directly to your scratchpad"
                            : "Create & save to your scratchpad"}
                        </Text>
                      </View>
                    </View>
                    <ChevronRight size={16} color={colors.primary} />
                  </Pressable>
                ) : null
              }
              ListEmptyComponent={
                <View className="py-8 items-center justify-center">
                  {isLoading ? (
                    <ActivityIndicator size="small" color={colors.primary} />
                  ) : (
                    <Text className="text-xs text-text-secondary">
                      No matching notes found
                    </Text>
                  )}
                </View>
              }
              renderItem={({ item }) => (
                <Pressable
                  onPress={() => handleSelectExistingNote(item)}
                  disabled={isBusy}
                  className="p-3 rounded-xl border border-border/70 bg-background-element active:bg-background-selected flex-row items-center justify-between">
                  <View className="flex-row items-center gap-3 flex-1 min-w-0 mr-2">
                    <View className="w-8 h-8 rounded-lg bg-background border border-border/60 items-center justify-center shrink-0">
                      <StickyNote size={15} color={colors.primary} />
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
                          {item.content.trim()}
                        </Text>
                      ) : null}
                    </View>
                  </View>
                  <Text className="text-[10px] text-text-secondary shrink-0">
                    {new Date(item.updatedAt).toLocaleDateString([], {
                      month: "short",
                      day: "numeric",
                    })}
                  </Text>
                </Pressable>
              )}
            />
          </View>
        )}
      </View>
    </KeyboardAvoidingView>
  );
}
