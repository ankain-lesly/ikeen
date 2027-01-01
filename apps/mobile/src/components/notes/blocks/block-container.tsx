import React, {
  forwardRef,
  useCallback,
  useImperativeHandle,
  useLayoutEffect,
  useMemo,
  useRef,
} from "react";
import {
  FlatList,
  View,
  type ListRenderItemInfo,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import type {
  MediaItem,
  Note,
  NoteBlock,
  UpdateBlockInput,
} from "@/lib/types/notes";
import {
  createBlock,
  deleteBlock,
  reorderBlocks,
} from "@/lib/queries/note-blocks";
import { BlockWrapper } from "./block-wrapper";
import { TextBlock } from "./text-block";
import { ListBlock } from "./list-block";
import { MediaBlock } from "./media-block";
import { cloneBlockInput } from "./block-factories";
import { useStagedBlockUpdates } from "./use-staged-block-updates";
import {
  MarkdownBody,
  MarkdownEditor,
  formatActiveMarkdownEditor,
  type MarkdownEditorHandle,
  type MarkdownFormatAction,
} from "@/components/markdown";

const BlockSeparator = () => <View className="h-2" />;
const keyExtractor = (block: NoteBlock) => block.id;

export type BlockContainerHandle = {
  flushBlocks: () => Promise<void>;
  focusContent: () => void;
  formatContent: (action: MarkdownFormatAction) => void;
  scrollToTop: () => void;
};

export interface BlockContainerProps {
  note: Note;
  liveBlocks: NoteBlock[];
  isEditing: boolean;
  onStartEditing: () => void;
  onContentChange?: (t: string) => void;
  onRequestRecordAudio?: (blockId: string) => void;
  onSetNoteBackground?: (item: MediaItem) => void;
  listHeader?: React.ReactElement | null;
  listFooter?: React.ReactElement | null;
  contentContainerStyle?: StyleProp<ViewStyle>;
  contentContainerClassName?: string;
}

interface BlockRowProps {
  block: NoteBlock;
  index: number;
  totalBlocks: number;
  isEditing: boolean;
  onStartEditing?: () => void;
  onStageUpdate: (blockId: string, updates: UpdateBlockInput) => void;
  onImmediateUpdate: (
    blockId: string,
    updates: UpdateBlockInput,
  ) => Promise<void>;
  onCommit: (blockId: string) => Promise<void>;
  onMoveBlock: (index: number, direction: -1 | 1) => Promise<void>;
  onDelete: (blockId: string) => Promise<void>;
  onDuplicate: (block: NoteBlock, index: number) => Promise<void>;
  onRequestRecordAudio?: (blockId: string) => void;
  onSetNoteBackground?: (item: MediaItem) => void;
}

/**
 * Memoized row wrapper so typing inside one block never re-renders sibling blocks.
 */
const BlockRow = React.memo(function BlockRow({
  block,
  index,
  totalBlocks,
  isEditing,
  onStartEditing,
  onStageUpdate,
  onImmediateUpdate,
  onCommit,
  onMoveBlock,
  onDelete,
  onDuplicate,
  onRequestRecordAudio,
  onSetNoteBackground,
}: BlockRowProps) {
  const handleStage = useCallback(
    (updates: UpdateBlockInput) => onStageUpdate(block.id, updates),
    [block.id, onStageUpdate],
  );
  const handleImmediate = useCallback(
    (updates: UpdateBlockInput) => {
      void onImmediateUpdate(block.id, updates);
    },
    [block.id, onImmediateUpdate],
  );
  const handleCommit = useCallback(() => {
    void onCommit(block.id);
  }, [block.id, onCommit]);

  return (
    <BlockWrapper
      block={block}
      isEditing={isEditing}
      canMoveUp={index > 0}
      canMoveDown={index < totalBlocks - 1}
      onMoveUp={() => void onMoveBlock(index, -1)}
      onMoveDown={() => void onMoveBlock(index, 1)}
      onDelete={() => void onDelete(block.id)}
      onDuplicate={() => void onDuplicate(block, index)}>
      {block.type === "text" ? (
        <TextBlock
          block={block}
          isEditing={isEditing}
          onChangeContent={(content) => handleStage({ content })}
          onBlur={handleCommit}
        />
      ) : block.type === "list" ? (
        <ListBlock
          block={block}
          isEditing={isEditing}
          onStageUpdate={handleStage}
          onImmediateUpdate={handleImmediate}
          onCommit={handleCommit}
          onStartEditing={onStartEditing}
        />
      ) : block.type === "media" ? (
        <MediaBlock
          block={block}
          isEditing={isEditing}
          onStageContent={(content) => handleStage({ content })}
          onImmediateContent={(content) => handleImmediate({ content })}
          onCommit={handleCommit}
          onRequestRecordAudio={
            onRequestRecordAudio
              ? () => onRequestRecordAudio(block.id)
              : undefined
          }
          onSetNoteBackground={onSetNoteBackground}
        />
      ) : null}
    </BlockWrapper>
  );
});

export const BlockContainer = React.memo(
  forwardRef<BlockContainerHandle, BlockContainerProps>(function BlockContainer(
    {
      note,
      isEditing,
      onStartEditing,
      onContentChange,
      onRequestRecordAudio,
      onSetNoteBackground,
      liveBlocks,
      listHeader,
      listFooter,
      contentContainerStyle,
      contentContainerClassName,
    },
    ref,
  ) {
    const flatListRef = useRef<FlatList<NoteBlock>>(null);
    const contentEditorRef = useRef<MarkdownEditorHandle>(null);

    const {
      blocks,
      clearDirtyEntry,
      handleStageUpdate,
      commitBlock,
      handleImmediateUpdate,
      flushBlocks,
    } = useStagedBlockUpdates(liveBlocks);

    const blocksRef = useRef(blocks);
    useLayoutEffect(() => {
      blocksRef.current = blocks;
    });

    useImperativeHandle(
      ref,
      () => ({
        flushBlocks,
        focusContent: () => contentEditorRef.current?.focus(),
        formatContent: (action: MarkdownFormatAction) => {
          if (!formatActiveMarkdownEditor(action)) {
            contentEditorRef.current?.format(action);
          }
        },
        scrollToTop: () =>
          flatListRef.current?.scrollToOffset({ offset: 0, animated: true }),
      }),
      [flushBlocks],
    );

    const handleDelete = useCallback(
      async (blockId: string) => {
        clearDirtyEntry(blockId);
        try {
          await deleteBlock(blockId);
        } catch (err) {
          console.error("[BlockContainer] Delete block error:", err);
        }
      },
      [clearDirtyEntry],
    );

    const handleDuplicate = useCallback(
      async (block: NoteBlock, currentIndex: number) => {
        try {
          await commitBlock(block.id);
          const created = await createBlock(
            note.id,
            cloneBlockInput(block, currentIndex + 1),
          );
          const nextIds = blocksRef.current.map((b) => b.id);
          nextIds.splice(currentIndex + 1, 0, created.id);
          await reorderBlocks(note.id, nextIds);
        } catch (err) {
          console.error("[BlockContainer] Duplicate block error:", err);
        }
      },
      [commitBlock, note.id],
    );

    const handleMoveBlock = useCallback(
      async (index: number, direction: -1 | 1) => {
        const cur = blocksRef.current;
        const targetIndex = index + direction;
        if (targetIndex < 0 || targetIndex >= cur.length) return;
        await flushBlocks();
        const ids = cur.map((b) => b.id);
        [ids[index], ids[targetIndex]] = [ids[targetIndex], ids[index]];
        await reorderBlocks(note.id, ids);
      },
      [flushBlocks, note.id],
    );

    const renderItem = useCallback(
      ({ item, index }: ListRenderItemInfo<NoteBlock>) => (
        <BlockRow
          block={item}
          index={index}
          totalBlocks={blocks.length}
          isEditing={isEditing}
          onStartEditing={onStartEditing}
          onStageUpdate={handleStageUpdate}
          onImmediateUpdate={handleImmediateUpdate}
          onCommit={commitBlock}
          onMoveBlock={handleMoveBlock}
          onDelete={handleDelete}
          onDuplicate={handleDuplicate}
          onRequestRecordAudio={onRequestRecordAudio}
          onSetNoteBackground={onSetNoteBackground}
        />
      ),
      [
        blocks.length,
        isEditing,
        onStartEditing,
        handleStageUpdate,
        handleImmediateUpdate,
        commitBlock,
        handleMoveBlock,
        handleDelete,
        handleDuplicate,
        onRequestRecordAudio,
        onSetNoteBackground,
      ],
    );

    const headerElement = useMemo(
      () => (
        <View className="w-full mb-2">
          {listHeader}
          {isEditing ? (
            <MarkdownEditor
              ref={contentEditorRef}
              defaultValue={note.content}
              placeholder="Start typing..."
              onChangeText={onContentChange}
            />
          ) : note.content.trim() ? (
            <MarkdownBody source={note.content} />
          ) : null}
        </View>
      ),
      [listHeader, isEditing, note.content, onContentChange],
    );

    return (
      <FlatList
        ref={flatListRef}
        data={blocks}
        keyExtractor={keyExtractor}
        renderItem={renderItem}
        ItemSeparatorComponent={BlockSeparator}
        ListHeaderComponent={headerElement}
        ListFooterComponent={listFooter ?? undefined}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        removeClippedSubviews={false}
        className="flex-1 rounded-2xl"
        contentContainerClassName={contentContainerClassName ?? "px-3 pb-32"}
        contentContainerStyle={contentContainerStyle}
      />
    );
  }),
);
