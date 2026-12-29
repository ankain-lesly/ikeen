import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import {
  AppState,
  Keyboard,
  Platform,
  Pressable,
  Text,
  TextInput,
  TextInputEndEditingEvent,
  View,
} from "react-native";
import { Stack, router, useNavigation } from "expo-router";
import { useHeaderHeight } from "expo-router/build/react-navigation/elements";
import * as Haptics from "@/lib/haptics";
import {
  ChevronDown,
  ChevronLeft,
  Clock,
  Folder,
  Info,
  MoreHorizontal,
  Pin,
  Plus,
  Sparkles,
  X,
} from "lucide-react-native";
import { OptionSheet, type SheetAction } from "@/components/ui/option-sheet";
import { NoteBottomToolBar } from "@/components/notes/note-accessory-bar";
import { NoteInfoSheet } from "@/components/notes/note-info-sheet";
import { useTheme } from "@/hooks/use-theme";
import { useFeatureSheet } from "@/lib/settings/feature-discovery-store";
import { useDoubleTap } from "@/hooks/use-double-tap";
import { toast } from "@/lib/toast";
import {
  createNote,
  getNoteById,
  moveNoteToFolder,
  updateNote,
} from "@/lib/queries/notes";
import { useLiveFolder } from "@/lib/queries/folders";
import { markUnlockedInSession } from "@/lib/auth/biometric-auth";
import type {
  CreateBlockInput,
  MediaBlock as MediaBlockType,
  MediaItem,
  NoteSelect,
} from "@/lib/types/notes";
import { NotesOptionsDropdown } from "@/components/notes/notes-options-dropdown";
import {
  NoteRemindersSection,
  type NoteRemindersSectionHandle,
} from "./note-reminders-section";
import { log } from "@repo/utils";

import { MoveToFolderSheet } from "@/components/notes/move-to-folder-sheet";
import { ShareNoteSheet } from "@/components/notes/share-note-sheet";
import { AudioRecordingSheet } from "@/components/notes/audio-recording-sheet";
import { AppBackgroundSurface } from "@/components/notes/background-canvas";
import { BackgroundPickerSheet } from "@/components/notes/background-picker-sheet";
import { type BackgroundSettings, type NoteSettings } from "@repo/types";
import { GestureDetector } from "react-native-gesture-handler";
import { KeyboardGradualAnimation } from "@/components/keyboard-gradual-animation";
import { type MarkdownFormatAction } from "@/components/markdown";
import {
  BlockContainer,
  createDefaultChecklistBlockInput,
  createDefaultMediaBlockInput,
  createDefaultTextBlockInput,
  type BlockContainerHandle,
} from "@/components/notes/blocks";
import {
  createBlock,
  formatNoteWithBlocks,
  updateBlock,
  useLiveNoteBlocks,
} from "@/lib/queries/note-blocks";
import {
  pickDocumentFile,
  pickImagesFromLibrary,
  takePhotoWithCamera,
} from "@/lib/media/pickers";
import * as Crypto from "expo-crypto";
import { countWords } from "@repo/utils/string";
import { useAuthStore } from "@/lib/auth/auth-store";
import { useNoteActions } from "@/hooks/use-note-actions";
import {
  enqueueMediaUpload,
  processMediaUploadQueue,
} from "@/lib/media/upload-service";

export interface ScratchpadActions {
  onChangeNote?: () => void;
  onMoveToAllNotes?: () => void;
  onReset?: () => void;
}

export interface NoteEditorProps {
  note?: NoteSelect;
  variant?: "default" | "scratchpad";
  onBack?: () => void;
  scratchpadActions?: ScratchpadActions;
}

export function NoteEditor({
  note: initialNote,
  variant = "default",
  onBack,
  scratchpadActions,
}: NoteEditorProps) {
  const isScratchpad = variant === "scratchpad";
  const colors = useTheme();
  const { user } = useAuthStore();
  const [isNoteOptionsOpen, setIsNoteOptionsOpen] = useState(false);
  const [isScratchpadOptionsOpen, setIsScratchpadOptionsOpen] = useState(false);
  const [isShareSheetVisible, setIsShareSheetVisible] = useState(false);
  const [isBackgroundSheetVisible, setIsBackgroundSheetVisible] =
    useState(false); 

  // Local note state
  const [note, setNote] = useState({
    ...(initialNote || {}),
    id: initialNote?.id || Crypto.randomUUID(),
    title: initialNote?.title || "",
    content: initialNote?.content || "",
    tags: (() => {
      try {
        const parsed: string[] = JSON.parse(initialNote?.tags || "[]");
        return Array.isArray(parsed) ? parsed : [];
      } catch {
        return [];
      }
    })(),
    isPinned: !!initialNote?.isPinned,
    isArchived: !!initialNote?.isArchived,
    folderId: initialNote?.folderId,
    settings: (() => {
      if (!initialNote?.settings) return null;
      try {
        return JSON.parse(initialNote.settings) as NoteSettings;
      } catch {
        return null;
      }
    })(),
    userId: user?.id,
    createdAt: initialNote?.createdAt || "",
    updatedAt: initialNote?.updatedAt || "",
  });

  // Track Notes Edit, Touched State
  const [isNewDraft, setIsNewDraft] = useState(!initialNote);
  const [hasEdited, setHasEdited] = useState(!initialNote);
  const [isEditing, setIsEditing] = useState(
    isScratchpad ? true : !initialNote,
  );
  const lastAppliedUpdatedAtRef = useRef<string>(initialNote?.updatedAt || "");

  // Sync inbound note updates (e.g. title/tags/folder from cloud pull) only when initialNote is strictly newer
  useEffect(() => {
    if (!initialNote?.updatedAt || hasEdited) return;
    if (
      initialNote.updatedAt !== lastAppliedUpdatedAtRef.current &&
      (!note.updatedAt || initialNote.updatedAt > note.updatedAt)
    ) {
      lastAppliedUpdatedAtRef.current = initialNote.updatedAt;
      setNote((prev) => ({
        ...prev,
        title: initialNote.title || "",
        content: initialNote.content || "",
        tags: (() => {
          try {
            const parsed: string[] = JSON.parse(initialNote.tags || "[]");
            return Array.isArray(parsed) ? parsed : [];
          } catch {
            return [];
          }
        })(),
        isPinned: !!initialNote.isPinned,
        isArchived: !!initialNote.isArchived,
        folderId: initialNote.folderId,
        updatedAt: initialNote.updatedAt,
      }));
    }
  }, [initialNote, initialNote?.updatedAt, hasEdited, note.updatedAt]);

  const contentDraftRef = useRef(note.content);
  const hasContentDraftRef = useRef(false);
  const folderIdRef = useRef(note.folderId);
  const hasEditedRef = useRef(hasEdited);
  useLayoutEffect(() => {
    hasEditedRef.current = hasEdited;
    folderIdRef.current = note.folderId;
  }, [hasEdited, note.folderId]);

  useEffect(() => {
    if (!hasContentDraftRef.current) {
      contentDraftRef.current = note.content;
    }
  }, [note.content]);

  // Update Notes Field - MAIN local update mechanism
  const updateNoteState = useCallback((key: keyof typeof note, value: any) => {
    setNote((prev) => ({ ...prev, [key]: value }));
    hasEditedRef.current = true;
    setHasEdited(true);
  }, []);

  // Zero-rerender body typing handler: buffers live text in a ref until save/Done
  const handleContentChange = useCallback((nextContent: string) => {
    contentDraftRef.current = nextContent;
    hasContentDraftRef.current = true;
    if (!hasEditedRef.current) {
      hasEditedRef.current = true;
      setHasEdited(true);
    }
  }, []);

  // Sheets & Tag Input
  const [infoSheetVisible, setInfoSheetVisible] = useState(false);
  const [isMoveFolderSheetVisible, setIsMoveFolderSheetVisible] =
    useState(false);
  const [newTagInputVisible, setNewTagInputVisible] = useState(false);
  const [isAudioRecordingOpen, setIsAudioRecordingOpen] = useState(false);
  const [targetAudioBlockId, setTargetAudioBlockId] = useState<string | null>(
    null,
  );
  const remindersSectionRef = useRef<NoteRemindersSectionHandle>(null);

  const { data: currentFolder } = useLiveFolder(note?.folderId || "");
  const { data: liveBlocks, isLoading } = useLiveNoteBlocks(note.id);

  // Once any block is created, `createBlock` has already persisted the parent note in SQLite
  const isUnpersistedDraft = isNewDraft && liveBlocks.length === 0;

  const navigation = useNavigation();

  const titleInputRef = useRef<TextInput>(null);
  const tagInputRef = useRef<TextInput>(null);
  const blockContainerRef = useRef<BlockContainerHandle>(null);
  const leavingRef = useRef(false);

  // Save function: flushes staged block edits and persists note metadata
  const saveNote = useCallback(
    async (_data?: typeof note) => {
      await blockContainerRef.current?.flushBlocks();

      const latestContent = hasContentDraftRef.current
        ? contentDraftRef.current
        : note.content;

      if (!hasEditedRef.current && !hasContentDraftRef.current) return;

      const data = { ...note, content: latestContent };
      log({
        message: ">>> LOG: Saving...",
        mode: _data ? "external" : "internal",
      });

      const isEmpty =
        !data.title?.trim() &&
        !data.content?.trim() &&
        (!data.tags || data.tags.length === 0) &&
        liveBlocks.length === 0;

      try {
        const existingNote = isNewDraft ? await getNoteById(data.id) : null;
        const shouldCreate = isNewDraft && !existingNote;

        if (shouldCreate && isEmpty) return;

        if (shouldCreate) {
          const created = await createNote({
            id: data.id,
            title: data.title || "",
            content: data.content || "",
            tags: data.tags || [],
            isPinned: !!data.isPinned,
            isArchived: !!data.isArchived,
            folderId: folderIdRef.current,
            userId: data?.userId,
          });
          lastAppliedUpdatedAtRef.current = created.updatedAt;
          setNote((prev) => ({
            ...prev,
            content: latestContent,
            createdAt: created.createdAt,
            updatedAt: created.updatedAt,
          }));
          setIsNewDraft(false);
        } else {
          const updated = await updateNote(data.id, {
            title: data.title || "",
            content: data.content || "",
            tags: data.tags || [],
            isPinned: !!data.isPinned,
            isArchived: !!data.isArchived,
            folderId: folderIdRef.current,
          });
          lastAppliedUpdatedAtRef.current = updated.updatedAt;
          setNote((prev) => ({
            ...prev,
            content: latestContent,
            updatedAt: updated.updatedAt,
          }));
        }
        hasContentDraftRef.current = false;
        hasEditedRef.current = false;
        setHasEdited(false);
      } catch (err) {
        console.log("[🚨] Failed to save note:", err);
      } finally {
        setIsNewDraft(false);
        log({
          message: `>>> LOG: New Note ${isNewDraft ? "Created" : "Update"}`,
        });
      }
    },
    [isNewDraft, liveBlocks.length, note],
  );

  useEffect(() => {
    const subscription = AppState.addEventListener("change", (state) => {
      if (state !== "background") return;
      void (async () => {
        await saveNote();
        log({ message: ">>> LOG: Save Note on state", state });
      })();
    });
    return () => subscription.remove();
  }, [saveNote]);

  useEffect(() => {
    const unsubscribe = navigation.addListener("beforeRemove", (e) => {
      if (leavingRef.current) return;
      e.preventDefault();
      leavingRef.current = true;
      void (async () => {
        try {
          await saveNote();
          log({ message: ">>> LOG: Save Note on back button" });
        } finally {
          navigation.dispatch(e.data.action);
        }
      })();
    });
    return unsubscribe;
  }, [navigation, saveNote]);

  const startEditing = useCallback(() => {
    setIsEditing(true);
  }, []);

  const handleDoneEditing = useCallback(async () => {
    Keyboard.dismiss();
    await saveNote(note);
    setIsEditing(false);
  }, [saveNote, note]);

  const { presentGuide } = useFeatureSheet();

  const scratchpadOptionsActions: SheetAction[] = useMemo(
    () => [
      {
        label: "About Scratchpad",
        color: colors.text,
        icon: <Info size={18} color={colors.textSecondary} />,
        onPress: () => {
          setIsScratchpadOptionsOpen(false);
          setTimeout(() => presentGuide("scratchpad"), 150);
        },
      },
      {
        label: "Reset Scratchpad",
        color: "#ef4444",
        icon: <MoreHorizontal size={18} color="#ef4444" />,
        onPress: async () => {
          setIsScratchpadOptionsOpen(false);
          await saveNote();
          scratchpadActions?.onReset?.();
        },
      },
    ],
    [
      colors.text,
      colors.textSecondary,
      presentGuide,
      saveNote,
      scratchpadActions,
    ],
  );

  const handleTitleChange = (newTitle: string) => {
    updateNoteState("title", newTitle);
  };

  const formatContent = useCallback((action: MarkdownFormatAction) => {
    blockContainerRef.current?.formatContent(action);
  }, []);

  const openTagPrompt = useCallback(() => {
    setNewTagInputVisible(true);
    blockContainerRef.current?.scrollToTop();
    requestAnimationFrame(() => {
      tagInputRef.current?.focus();
    });
  }, []);

  const handleAddBlock = useCallback(
    async (input: CreateBlockInput, label: string) => {
      try {
        await createBlock(note.id, input);
        setHasEdited(true);
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      } catch (err) {
        console.error(`[NoteEditor] Failed to add ${label}:`, err);
        toast.error(`Failed to add ${label}`);
      }
    },
    [note.id],
  );

  const handleAddTextBlock = useCallback(() => {
    void handleAddBlock(createDefaultTextBlockInput(), "text block");

    if (!isEditing) setIsEditing(true);
  }, [handleAddBlock, isEditing]);

  const handleAddCheckboxBlock = useCallback(() => {
    void handleAddBlock(createDefaultChecklistBlockInput(), "checkbox block");

    if (!isEditing) setIsEditing(true);
  }, [handleAddBlock, isEditing]);

  const handleAppendMediaItems = useCallback(
    async (newItems: MediaItem[]) => {
      if (newItems.length === 0) return;
      try {
        await createBlock(note.id, createDefaultMediaBlockInput(newItems));

        setHasEdited(true);
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      } catch (err) {
        console.error("[NoteEditor] Failed to create media block:", err);
        toast.error("Failed to add media");
      }
    },
    [note.id],
  );

  const handleTakePhoto = useCallback(async () => {
    const photo = await takePhotoWithCamera();
    if (photo) await handleAppendMediaItems([photo]);
  }, [handleAppendMediaItems]);

  const handlePickMedia = useCallback(async () => {
    const picked = await pickImagesFromLibrary({ allowsMultiple: true });
    if (picked.length > 0) await handleAppendMediaItems(picked);
  }, [handleAppendMediaItems]);

  const handleAttachFile = useCallback(async () => {
    const files = await pickDocumentFile();
    if (files.length > 0) await handleAppendMediaItems(files);
  }, [handleAppendMediaItems]);

  const shareableContent = useMemo(
    () => formatNoteWithBlocks(note.content, liveBlocks),
    [liveBlocks, note.content],
  );

  const handleDeleteSuccess = useCallback(() => {
    leavingRef.current = true;
    setIsEditing(false);
    router.back();
  }, []);

  const actions = useNoteActions({
    noteId: note.id ?? "",
    title: note.title,
    content: shareableContent,
    isPinned: note.isPinned,
    isArchived: note.isArchived,
    isDeleted: false,
    isNewDraft: isUnpersistedDraft,
    onUpdateState: updateNoteState,
    onDeleteSuccess: handleDeleteSuccess,
  });

  const handleTogglePin = actions.handleTogglePin;
  const handleShare = actions.handleShareNote;

  const handleAddTag = (e: TextInputEndEditingEvent) => {
    const text = e.nativeEvent.text;
    const trimmed = text.trim().toLowerCase().replace(/^#/, "");
    if (trimmed && !note.tags.includes(trimmed)) {
      const updatedTags = [...note.tags, trimmed];
      updateNoteState("tags", updatedTags);
      tagInputRef.current?.clear();

      if (!isEditing) setIsEditing(true);
    }
  };

  const handleRemoveTag = async (tagToRemove: string) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    const updatedTags = note.tags.filter((t) => t !== tagToRemove);
    updateNoteState("tags", updatedTags);

    if (!isEditing) setIsEditing(true);
  };

  const wordCount = useMemo(
    () => countWords(shareableContent),
    [shareableContent],
  );

  const noteWithFullContent = useMemo(
    () => ({ ...note, content: shareableContent }),
    [note, shareableContent],
  );

  const titleDoubleTapGesture = useDoubleTap(startEditing);

  const parsedNoteSettings = note.settings ?? null;

  const handleUpdateNoteBackground = useCallback(
    async (nextBackground: BackgroundSettings | null) => {
      const nextSettings: NoteSettings | null = nextBackground
        ? { ...(parsedNoteSettings ?? {}), background: nextBackground }
        : (() => {
            if (!parsedNoteSettings) return null;
            const { background: _removed, ...rest } = parsedNoteSettings;
            return Object.keys(rest).length > 0 ? rest : null;
          })();
      setNote((prev) => ({ ...prev, settings: nextSettings }));
      if (!isUnpersistedDraft) {
        try {
          await updateNote(note.id, { settings: nextSettings });
        } catch {
          toast.error("Failed to save background");
        }
      }
    },
    [parsedNoteSettings, isUnpersistedDraft, note.id],
  );

  const handleSetMediaAsNoteBackground = useCallback(
    async (item: MediaItem) => {
      const localUri = item.localUri ?? undefined;
      const remoteUrl =
        item.url && /^https?:\/\//i.test(item.url) ? item.url : undefined;
      if (!localUri && !remoteUrl) return;
      await handleUpdateNoteBackground({
        type: "image",
        ...(remoteUrl ? { value: remoteUrl } : {}),
        ...(localUri ? { localUri } : {}),
        opacity: 0.55,
      });
      if (!remoteUrl && localUri && !isUnpersistedDraft) {
        await enqueueMediaUpload({
          id: item.id,
          entity: "note_background",
          entityId: note.id,
          localUri,
        });
        void processMediaUploadQueue();
      }
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      toast.success("Note background updated");
    },
    [handleUpdateNoteBackground, isUnpersistedDraft, note.id],
  );

  const headerHeight = useHeaderHeight();

  const noteBackgroundOverride = parsedNoteSettings?.background ?? null;

  if (isLoading) return null;

  return (
    <View className="flex-1 w-full">
      <Stack.Screen
        options={{
          headerShown: true,
          headerTransparent: true,
          headerStyle: { backgroundColor: "transparent" },
          title: isScratchpad ? "Scratchpad" : "",
          headerLeft: onBack
            ? () => (
                <Pressable
                  className="p-2 -ml-2 rounded-full justify-center items-center active:opacity-70"
                  onPress={onBack}
                  hitSlop={8}
                  accessibilityRole="button"
                  accessibilityLabel="Go back">
                  <ChevronLeft size={22} color={colors.text} />
                </Pressable>
              )
            : undefined,
          ...(Platform.OS === "android"
            ? {
                headerRight: () => (
                  <View className="flex-row items-center gap-1">
                    {!isScratchpad && (
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={note.isPinned ? "Unpin note" : "Pin note"}
                        hitSlop={6}
                        onPress={handleTogglePin}
                        className="p-2 rounded-full active:opacity-60">
                        <Pin
                          size={20}
                          color={note.isPinned ? colors.primary : colors.text}
                          fill={note.isPinned ? colors.primary : "none"}
                        />
                      </Pressable>
                    )}

                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="Ask iKeen AI"
                      hitSlop={6}
                      onPress={() => {
                        router.push({
                          pathname: "/agent",
                          params: {
                            prompt: `Let's brainstorm on my note "${note.title || "Untitled Note"}" with ID "${note.id}"`,
                          },
                        });
                      }}
                      className="p-2 rounded-full active:opacity-60">
                      <Sparkles size={20} color={colors.text} />
                    </Pressable>

                    {!isScratchpad &&
                      !isNewDraft &&
                      note.id &&
                      user?.type === "admin" && (
                        <Pressable
                          accessibilityRole="button"
                          accessibilityLabel="View note history"
                          hitSlop={6}
                          onPress={() => {
                            Haptics.selectionAsync();
                            router.push({
                              pathname: "/notes/[id]/history",
                              params: { id: note.id },
                            });
                          }}
                          className="p-2 rounded-full active:opacity-60">
                          <Clock size={20} color={colors.text} />
                        </Pressable>
                      )}

                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="More options"
                      hitSlop={6}
                      onPress={() => {
                        Haptics.selectionAsync();
                        if (isScratchpad) {
                          setIsScratchpadOptionsOpen(true);
                        } else {
                          setIsNoteOptionsOpen(true);
                        }
                      }}
                      className="p-2 rounded-full active:opacity-60">
                      <MoreHorizontal size={20} color={colors.text} />
                    </Pressable>
                  </View>
                ),
              }
            : {}),
        }}
      />
      {Platform.OS === "ios" && (
        <Stack.Toolbar placement="right" tintColor={colors.text}>
          {!isScratchpad && (
            <Stack.Toolbar.Button
              tintColor={note.isPinned ? colors.primary : colors.text}
              icon={note.isPinned ? "pin.fill" : "pin"}
              onPress={handleTogglePin}
            />
          )}
          <Stack.Toolbar.Button
            icon="sparkles"
            onPress={() => {
              router.push({
                pathname: "/agent",
                params: {
                  prompt: `Let's brainstorm on my note "${note.title || "Untitled Note"}" with ID "${note.id}"`,
                },
              });
            }}
          />
          {!isScratchpad &&
            !isNewDraft &&
            note.id &&
            user?.type === "admin" && (
              <Stack.Toolbar.Button
                icon="clock"
                onPress={() => {
                  Haptics.selectionAsync();
                  router.push({
                    pathname: "/notes/[id]/history",
                    params: { id: note.id },
                  });
                }}
              />
            )}
          <Stack.Toolbar.Button
            icon="ellipsis.circle"
            onPress={() => {
              Haptics.selectionAsync();
              if (isScratchpad) {
                setIsScratchpadOptionsOpen(true);
              } else {
                setIsNoteOptionsOpen(true);
              }
            }}
          />
        </Stack.Toolbar>
      )}
      {!isScratchpad && (
        <NotesOptionsDropdown
          variant="sheet"
          hideTrigger
          isExpanded={isNoteOptionsOpen}
          setIsExpanded={setIsNoteOptionsOpen}
          lastEdited={note?.updatedAt}
          isNewDraft={isUnpersistedDraft}
          note={noteWithFullContent}
          onUpdateState={updateNoteState}
          onDeleteSuccess={handleDeleteSuccess}
          onReminder={
            !isUnpersistedDraft
              ? () => remindersSectionRef.current?.openAddReminder()
              : undefined
          }
          onShowInfo={() => setInfoSheetVisible(true)}
          onMoveToFolder={() => setIsMoveFolderSheetVisible(true)}
          onShareLink={() => setIsShareSheetVisible(true)}
          onChangeBackground={() => setIsBackgroundSheetVisible(true)}
        />
      )}
      <AppBackgroundSurface override={noteBackgroundOverride ?? undefined} />

      {/* Note Writing / Reading Canvas */}
      <View className="flex-1 px-2">
        <BlockContainer
          liveBlocks={liveBlocks}
          ref={blockContainerRef}
          note={note}
          isEditing={isEditing}
          onContentChange={handleContentChange}
          onStartEditing={startEditing}
          onRequestRecordAudio={(blockId) => {
            setTargetAudioBlockId(blockId);
            setIsAudioRecordingOpen(true);
          }}
          onSetNoteBackground={(item) =>
            void handleSetMediaAsNoteBackground(item)
          }
          contentContainerStyle={{
            paddingTop: headerHeight + 8,
          }}
          listHeader={
            !isScratchpad ? (
              <>
                <View className="pt-1 mb-2">
                  {/* Folder Picker Metadata Pill */}
                  <Pressable
                    onPress={() => setIsMoveFolderSheetVisible(true)}
                    hitSlop={6}
                    className="self-start flex-row items-center gap-1.5 py-1 mb-1 active:opacity-70">
                    <Folder
                      size={14}
                      color={currentFolder?.color || colors.textSecondary}
                    />
                    <Text
                      className="text-xs font-medium"
                      numberOfLines={1}
                      style={{
                        maxWidth: 160,
                        color: currentFolder?.color || colors.textSecondary,
                      }}>
                      {currentFolder ? currentFolder.name : "Unorganized"}
                    </Text>
                    <ChevronDown size={13} color={colors.textSecondary} />
                  </Pressable>

                  {isEditing ? (
                    <TextInput
                      ref={titleInputRef}
                      className="text-2xl font-normal leading-8 tracking-tight py-1 text-text"
                      placeholder="Untitled note"
                      placeholderTextColor={colors.textSecondary}
                      value={note.title}
                      onChangeText={handleTitleChange}
                      onBlur={() => {
                        if (hasEdited) void saveNote();
                      }}
                      returnKeyType="next"
                      onSubmitEditing={() =>
                        blockContainerRef.current?.focusContent()
                      }
                      multiline
                      editable={isEditing}
                      pointerEvents={isEditing ? "auto" : "none"}
                    />
                  ) : (
                    <GestureDetector gesture={titleDoubleTapGesture}>
                      <Text className="text-2xl font-normal leading-8 tracking-tight py-1 text-text">
                        {note.title || "Untitled note"}
                      </Text>
                    </GestureDetector>
                  )}
                </View>

                <View className="mb-3">
                  <View className="flex-row flex-wrap items-center gap-1.5 mb-1">
                    {note.tags.map((tag) => (
                      <View
                        key={tag}
                        className="flex-row items-center gap-1.5 px-2.5 py-1 rounded-xl border border-border bg-background-element active:opacity-80">
                        <Text className="text-xs font-medium text-text">
                          #{tag}
                        </Text>
                        <Pressable
                          hitSlop={8}
                          onPress={() => handleRemoveTag(tag)}>
                          <X size={12} color={colors.textSecondary} />
                        </Pressable>
                      </View>
                    ))}

                    {newTagInputVisible ? (
                      <View className="flex-row items-center px-2 h-6.5 rounded-xl border border-primary bg-background-element">
                        <Text className="text-xs text-text-secondary">#</Text>
                        <TextInput
                          ref={tagInputRef}
                          className="text-xs py-0 px-0.5 min-w-10 text-text"
                          placeholder="tag"
                          placeholderTextColor={colors.textSecondary}
                          autoFocus
                          submitBehavior="submit"
                          onSubmitEditing={handleAddTag}
                          onEndEditing={handleAddTag}
                          returnKeyType="done"
                          autoCapitalize="none"
                        />
                      </View>
                    ) : (
                      <Pressable
                        className="flex-row items-center gap-1 px-2.5 py-1 rounded-xl border border-dashed border-border bg-background-element active:opacity-70"
                        onPress={() => {
                          Haptics.selectionAsync();
                          setNewTagInputVisible(true);
                        }}>
                        <Plus size={12} color={colors.textSecondary} />
                        <Text className="text-xs font-medium text-text-secondary">
                          Tag
                        </Text>
                      </Pressable>
                    )}
                  </View>
                </View>
              </>
            ) : null
          }
          listFooter={
            <NoteRemindersSection
              ref={remindersSectionRef}
              noteId={note.id}
              noteTitle={note.title}
            />
          }
        />
      </View>
      {/* Accessory / Toolbar depending on mode */}
      <NoteBottomToolBar
        isEditing={isEditing}
        isSaving={false}
        onFormat={formatContent}
        onOpenTagPrompt={isScratchpad ? undefined : openTagPrompt}
        onOpenBackground={() => setIsBackgroundSheetVisible(true)}
        onDismiss={handleDoneEditing}
        wordCount={wordCount}
        onStartEditing={startEditing}
        onShare={
          isScratchpad ? handleShare : () => setIsShareSheetVisible(true)
        }
        isPinned={note.isPinned}
        onTogglePin={handleTogglePin}
        onAddTextBlock={handleAddTextBlock}
        onAddCheckboxBlock={handleAddCheckboxBlock}
        onAddMedia={handlePickMedia}
        onTakePhoto={handleTakePhoto}
        onAttachFile={handleAttachFile}
        onRecordAudio={() => {
          setTargetAudioBlockId(null);
          setIsAudioRecordingOpen(true);
        }}
      />
      {/* Note Info Details Modal Sheet */}
      {infoSheetVisible && (
        <NoteInfoSheet
          note={noteWithFullContent}
          visible={infoSheetVisible}
          folderName={currentFolder?.name}
          onClose={() => setInfoSheetVisible(false)}
          onOpenMoveToFolder={() => setIsMoveFolderSheetVisible(true)}
        />
      )}
      {/* Share Note Sheet */}
      {isShareSheetVisible && (
        <ShareNoteSheet
          noteId={note.id}
          noteTitle={note.title}
          onShareText={actions.handleShareNote}
          onCopyText={actions.handleCopyNote}
          isLockedFolder={Boolean(currentFolder?.isLocked)}
          isPresented={isShareSheetVisible}
          onDismiss={() => setIsShareSheetVisible(false)}
        />
      )}
      {/* Move to Folder Selector Sheet */}
      {isMoveFolderSheetVisible && (
        <MoveToFolderSheet
          isPresented={isMoveFolderSheetVisible}
          onDismiss={() => setIsMoveFolderSheetVisible(false)}
          currentFolderId={note?.folderId}
          onSelectFolder={async (newFolderId) => {
            if (!note.id) return;
            const prevFolderId = folderIdRef.current;
            folderIdRef.current = newFolderId;
            try {
              if (newFolderId) {
                markUnlockedInSession(newFolderId);
              }
              if (!isUnpersistedDraft) {
                const updated = await moveNoteToFolder(note.id, newFolderId);
                lastAppliedUpdatedAtRef.current = updated.updatedAt;
                setNote((prev) => ({
                  ...prev,
                  folderId: newFolderId,
                  updatedAt: updated.updatedAt,
                }));
              } else {
                updateNoteState("folderId", newFolderId);
              }
              toast.success("Folder updated");
            } catch {
              folderIdRef.current = prevFolderId;
              toast.error("Failed to move note");
            }
          }}
        />
      )}
      {/* Audio Recording Sheet */}
      {isAudioRecordingOpen && (
        <AudioRecordingSheet
          visible={isAudioRecordingOpen}
          onDismiss={() => {
            setIsAudioRecordingOpen(false);
            setTargetAudioBlockId(null);
          }}
          onFinished={async (recordingItem) => {
            if (targetAudioBlockId) {
              const targetBlock = liveBlocks.find(
                (b): b is MediaBlockType =>
                  b.id === targetAudioBlockId && b.type === "media",
              );
              if (targetBlock) {
                await updateBlock(targetBlock.id, {
                  content: [recordingItem, ...targetBlock.content],
                });
                setHasEdited(true);
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                setTargetAudioBlockId(null);
                return;
              }
            }
            await handleAppendMediaItems([recordingItem]);
            setTargetAudioBlockId(null);
          }}
        />
      )}
      {/* Per-Note Background Picker Sheet */}
      {isBackgroundSheetVisible && (
        <BackgroundPickerSheet
          isPresented={isBackgroundSheetVisible}
          onDismiss={() => setIsBackgroundSheetVisible(false)}
          mode="note"
          targetId={note.id}
          value={parsedNoteSettings?.background}
          onChange={handleUpdateNoteBackground}
        />
      )}
      {/* Scratchpad Options Sheet */}
      {isScratchpad && isScratchpadOptionsOpen ? (
        <OptionSheet
          isPresented={isScratchpadOptionsOpen}
          onDismiss={() => setIsScratchpadOptionsOpen(false)}
          title="Scratchpad Options"
          actions={scratchpadOptionsActions}
        />
      ) : null}

      <KeyboardGradualAnimation />
    </View>
  );
}
