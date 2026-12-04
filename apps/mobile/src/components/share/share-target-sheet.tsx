import React, { useState, useMemo, useCallback } from "react";
import {
  View,
  Text,
  TextInput,
  Pressable,
  FlatList,
  Image,
  ActivityIndicator,
} from "react-native";
import { OptionSheet } from "@/components/ui/option-sheet";
import { AppSwitch } from "@/components/ui/app-switch";
import { useTheme } from "@/hooks/use-theme";
import { useLiveNotes, createNote, updateNote } from "@/lib/queries/notes";
import {
  createScratchpadNote,
  resolveScratchpadNote,
} from "@/lib/queries/scratchpad";
import { createBlock, updateBlock, getNoteBlocks } from "@/lib/queries/note-blocks";
import {
  createDefaultMediaBlockInput,
  createDefaultTextBlockInput,
} from "@/components/notes/blocks/block-factories";
import { saveAssetToSandbox } from "@/lib/media/file-system";
import { useSettingsStore } from "@/lib/settings/settings-store";
import type { MediaItem, NoteBlock, NoteSelect as Note, NoteWithBlocks } from "@/lib/types/notes";
import type { ShareIntent, ShareIntentFile } from "expo-share-intent";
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

export type ShareIntentPayload = ShareIntent;

export interface ShareTargetSheetProps {
  isPresented: boolean;
  onDismiss: () => void;
  shareIntent: ShareIntentPayload | null;
}

export function ShareTargetSheet({
  isPresented,
  onDismiss,
  shareIntent,
}: ShareTargetSheetProps) {
  const colors = useTheme();
  const scratchpadNoteId = useSettingsStore((s) => s.scratchpadNoteId);
  const [activeTab, setActiveTab] = useState<"create" | "update">("create");
  const [createAsBlock, setCreateAsBlock] = useState<boolean>(false);
  const [search, setSearch] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Derive initial note title from shared content
  const initialTitle = useMemo(() => {
    if (!shareIntent) return "Shared Note";
    if (shareIntent.meta?.title) {
      return shareIntent.meta.title;
    }
    if (shareIntent.webUrl) {
      try {
        const parsed = new URL(shareIntent.webUrl);
        return `Link: ${parsed.hostname}`;
      } catch {
        return "Shared Link";
      }
    }
    if (shareIntent.text) {
      const firstLine = shareIntent.text.trim().split("\n")[0]?.trim();
      return firstLine && firstLine.length > 0
        ? firstLine.slice(0, 40)
        : "Shared Note";
    }
    if (shareIntent.files && shareIntent.files.length > 0) {
      const first = shareIntent.files[0];
      return (
        first?.fileName ||
        (shareIntent.type === "media" ? "Shared Media" : "Shared File")
      );
    }
    return "Shared Note";
  }, [shareIntent]);

  const [noteTitle, setNoteTitle] = useState(initialTitle);

  // Live notes list for search picker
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
      onDismiss();
      Toast.show({
        type: "success",
        text1: options?.openScratchpad ? "Saved to Scratchpad" : "Saved to iKeen",
        text2: title || "Untitled Note",
      });
      if (options?.openScratchpad) {
        router.push("/scratchpad");
      } else {
        router.push({
          pathname: "/notes/[id]",
          params: { id: targetNoteId },
        });
      }
    },
    [onDismiss],
  );

  // Process shared files into persisted MediaItems
  const processSharedMediaFiles = useCallback(async (): Promise<MediaItem[]> => {
    if (!shareIntent?.files || shareIntent.files.length === 0) return [];

    const items: MediaItem[] = [];

    for (const file of shareIntent.files) {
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
          file.path,
          category,
          file.fileName,
        );

        items.push({
          id: Crypto.randomUUID(),
          mediaType,
          localUri: saved.localUri,
          name: saved.name,
          metadata: {
            size: saved.size,
            mimeType: file.mimeType,
            width: file.width ?? undefined,
            height: file.height ?? undefined,
          },
        });
      } catch (err) {
        console.warn("[ShareTarget] Failed to save shared file to sandbox:", err);
      }
    }

    return items;
  }, [shareIntent]);

  // Shared append helper for both existing notes and Scratchpad
  const appendShareIntentToNote = useCallback(
    async (targetNote: Note | NoteWithBlocks, asBlock: boolean) => {
      if (!shareIntent) return;

      const hasFiles = Boolean(
        shareIntent.files && shareIntent.files.length > 0,
      );
      const textContent = shareIntent.text || shareIntent.webUrl || "";

      if (hasFiles) {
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
              const updatedContent = [
                ...existingMediaBlock.content,
                ...mediaItems,
              ];
              await updateBlock(existingMediaBlock.id, {
                content: updatedContent,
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
    [processSharedMediaFiles, shareIntent],
  );

  // ACTION 1: Create New Note
  const handleCreateNewNote = async () => {
    if (!shareIntent || isSubmitting) return;
    setIsSubmitting(true);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);

    try {
      const hasFiles = Boolean(
        shareIntent.files && shareIntent.files.length > 0,
      );
      const textContent = shareIntent.text || shareIntent.webUrl || "";

      const created = await createNote({
        title: noteTitle.trim() || initialTitle,
        content: textContent,
      });

      if (hasFiles) {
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

  // ACTION 2: Append or Add Block to Existing Note
  const handleSelectExistingNote = async (targetNote: Note | NoteWithBlocks) => {
    if (!shareIntent || isSubmitting) return;
    setIsSubmitting(true);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);

    try {
      await appendShareIntentToNote(targetNote, createAsBlock);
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

  // ACTION 3: Save directly to Scratchpad (auto-creating if uninitialized)
  const handleSaveToScratchpad = async () => {
    if (!shareIntent || isSubmitting) return;
    setIsSubmitting(true);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);

    try {
      const targetNote = scratchpadNote ?? (await createScratchpadNote());
      await appendShareIntentToNote(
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

  if (!shareIntent) return null;

  const isMedia = shareIntent.type === "media" || shareIntent.type === "file";
  const displaySnippet = shareIntent.text || shareIntent.webUrl;
  const filesCount = shareIntent.files?.length ?? 0;

  const compactSummary = (() => {
    if (displaySnippet) return displaySnippet.replace(/\s+/g, " ").trim();
    if (filesCount > 0) {
      const firstName = shareIntent.files?.[0]?.fileName || "Attached file";
      return filesCount > 1
        ? `${firstName} (+${filesCount - 1} more)`
        : firstName;
    }
    return `Incoming ${shareIntent.type ?? "content"}`;
  })();

  const renderTypeIcon = () => {
    if (shareIntent.type === "media") {
      return <ImageIcon size={15} color={colors.primary} />;
    }
    if (shareIntent.type === "weburl") {
      return <Link size={15} color={colors.primary} />;
    }
    if (shareIntent.type === "file") {
      return <File size={15} color={colors.primary} />;
    }
    return <FileText size={15} color={colors.primary} />;
  };

  return (
    <OptionSheet
      isPresented={isPresented}
      onDismiss={onDismiss}
      snapPoints={["full"]}
      title="Share to iKeen"
      matchHTMLContents={false}>
      <View className="flex-1 w-full gap-3 pt-1">
        {/* Shared Asset Preview Card (compact single-line bar on Add to Existing tab) */}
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
            <View className="flex-row items-center gap-2">
              {renderTypeIcon()}
              <Text className="text-xs font-semibold text-text-secondary uppercase tracking-wider">
                Incoming {shareIntent.type ?? "content"}
              </Text>
            </View>

            {/* Text / URL Snippet */}
            {displaySnippet && (
              <Text
                numberOfLines={3}
                className="text-xs font-mono text-text leading-relaxed">
                {displaySnippet}
              </Text>
            )}

            {/* Image Thumbnail Preview */}
            {shareIntent.files &&
              shareIntent.files.some((f: ShareIntentFile) =>
                f.mimeType?.toLowerCase().startsWith("image/"),
              ) && (
                <View className="flex-row items-center gap-2 mt-1">
                  {shareIntent.files
                    .filter((f: ShareIntentFile) =>
                      f.mimeType?.toLowerCase().startsWith("image/"),
                    )
                    .slice(0, 3)
                    .map((f: ShareIntentFile, idx: number) => (
                      <Image
                        key={idx}
                        source={{ uri: f.path }}
                        style={{ width: 64, height: 64, borderRadius: 8 }}
                        resizeMode="cover"
                      />
                    ))}
                  {shareIntent.files.filter((f: ShareIntentFile) =>
                    f.mimeType?.toLowerCase().startsWith("image/"),
                  ).length > 3 && (
                    <Text className="text-xs font-medium text-text-secondary">
                      +
                      {shareIntent.files.filter((f: ShareIntentFile) =>
                        f.mimeType?.toLowerCase().startsWith("image/"),
                      ).length - 3}{" "}
                      more
                    </Text>
                  )}
                </View>
              )}

            {/* Non-image file preview */}
            {shareIntent.files &&
              shareIntent.files.some(
                (f: ShareIntentFile) =>
                  !f.mimeType?.toLowerCase().startsWith("image/"),
              ) && (
                <Text numberOfLines={1} className="text-xs font-medium text-text">
                  {(() => {
                    const nonImages = shareIntent.files.filter(
                      (f: ShareIntentFile) =>
                        !f.mimeType?.toLowerCase().startsWith("image/"),
                    );
                    const first = nonImages[0]?.fileName || "Attached file";
                    return nonImages.length > 1
                      ? `${first} (+${nonImages.length - 1} more)`
                      : first;
                  })()}
                </Text>
              )}
          </View>
        )}

        {/* Tab Switcher: "New Note" vs "Add to Existing" */}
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

        {/* TAB 1: Create New Note Form */}
        {activeTab === "create" ? (
          <View className="gap-3 pt-1">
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
              disabled={isSubmitting}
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
              disabled={isSubmitting}
              className="h-11 rounded-xl border border-border/80 bg-background-element items-center justify-center flex-row gap-2 active:bg-background-selected">
              <StickyNote size={16} color={colors.primary} />
              <Text className="text-sm font-semibold text-text">
                Save to Scratchpad
              </Text>
            </Pressable>
          </View>
        ) : (
          /* TAB 2: Add to Existing Note */
          <View className="gap-3 pt-1 flex-1">
            {/* User Choice Toggle: Separate Block vs Append to Body/Media */}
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
              <AppSwitch
                value={createAsBlock}
                onValueChange={(val) => {
                  Haptics.selectionAsync();
                  setCreateAsBlock(val);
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
              nestedScrollEnabled={true}
              contentContainerStyle={{ paddingBottom: 28, gap: 8 }}
              ListHeaderComponent={
                search.trim().length === 0 ? (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Save to Scratchpad"
                    onPress={handleSaveToScratchpad}
                    disabled={isSubmitting}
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
                  disabled={isSubmitting}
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
    </OptionSheet>
  );
}
