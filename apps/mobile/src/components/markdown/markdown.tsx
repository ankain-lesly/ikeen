import {
  forwardRef,
  memo,
  useCallback,
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  TextInput,
  type TextInputInstance,
  type TextInputProps,
  type StyleProp,
  type TextStyle,
  type ViewStyle,
} from "react-native";
import {
  EnrichedMarkdownText,
  type LinkPressEvent,
} from "react-native-enriched-markdown";
import { useTheme } from "@/hooks/use-theme";
import { useMarkdownStyle } from "./markdown-styles";
import {
  applyMarkdownFormat,
  handleSmartListContinuation,
  type MarkdownFormatAction,
  type TextSelection,
} from "./markdown-format";
import { useRouter } from "expo-router";
import { OpenURLSheet, openExternalUrl } from "../notes/open-url-sheet";
import * as Haptics from "@/lib/haptics";

const IKEEN_NOTE_RE = /^ikeen:\/\/note\/([^/?#]+)/i;
const IKEEN_FOLDER_RE = /^ikeen:\/\/folder\/([^/?#]+)/i;

export type { MarkdownFormatAction };

export type EditorHistoryState = {
  canUndo: boolean;
  canRedo: boolean;
};

export type MarkdownEditorHandle = {
  focus: () => void;
  getMarkdown: () => Promise<string | null>;
  format: (action: MarkdownFormatAction) => void;
  undo: () => void;
  redo: () => void;
  getHistoryState: () => EditorHistoryState;
};

type HistoryEntry = {
  text: string;
  selection: TextSelection;
};

const MAX_HISTORY_ENTRIES = 50;
const HISTORY_PAUSE_MS = 650;

const containerStyle: StyleProp<ViewStyle> = {
  width: "100%",
};

const editorStyle = {
  width: "100%",
  verticalAlign: "top",
  textAlignVertical: "top",
  fontSize: 16,
  lineHeight: 24,
} as const;

export const MarkdownBody = memo(function MarkdownBody({
  source,
  size = 16,
  streaming = false,
}: {
  source: string;
  size?: 14 | 16;
  streaming?: boolean;
}) {
  const router = useRouter();
  const [isUrlSheetOpen, setUrlSheetOpen] = useState(false);
  const [url, setUrl] = useState<string | null>(null);

  const handleLinkPress = useCallback(
    ({ url: pressedUrl }: LinkPressEvent) => {
      const noteMatch = pressedUrl.match(IKEEN_NOTE_RE);
      if (noteMatch?.[1]) {
        void Haptics.selectionAsync();
        router.push({ pathname: "/notes/[id]", params: { id: noteMatch[1] } });
        return;
      }
      const folderMatch = pressedUrl.match(IKEEN_FOLDER_RE);
      if (folderMatch?.[1]) {
        void Haptics.selectionAsync();
        router.push({
          pathname: "/folders/[id]",
          params: { id: folderMatch[1] },
        });
        return;
      }
      openExternalUrl(pressedUrl);
    },
    [router],
  );

  const handleLinkLongPress = useCallback(
    ({ url: pressedUrl }: LinkPressEvent) => {
      if (pressedUrl.startsWith("ikeen://")) return;
      void Haptics.selectionAsync();
      setUrl(pressedUrl);
      setUrlSheetOpen(true);
    },
    [],
  );

  const style = useMarkdownStyle(size);
  return (
    <>
      <EnrichedMarkdownText
        markdown={source}
        flavor="github"
        markdownStyle={style}
        containerStyle={containerStyle}
        streamingAnimation={streaming}
        enableTaskListItemToggle={false}
        onLinkPress={handleLinkPress}
        onLinkLongPress={handleLinkLongPress}
      />
      {isUrlSheetOpen && url && (
        <OpenURLSheet
          isSheetOpen={isUrlSheetOpen}
          url={url}
          onDismiss={() => setUrlSheetOpen(false)}
        />
      )}
    </>
  );
});

let activeEditorHandle: MarkdownEditorHandle | null = null;
const historyListeners = new Set<(state: EditorHistoryState) => void>();

function notifyHistoryListeners() {
  const state: EditorHistoryState = activeEditorHandle
    ? activeEditorHandle.getHistoryState()
    : { canUndo: false, canRedo: false };
  for (const listener of historyListeners) {
    listener(state);
  }
}

export function subscribeActiveEditorHistory(
  listener: (state: EditorHistoryState) => void,
): () => void {
  historyListeners.add(listener);
  listener(
    activeEditorHandle
      ? activeEditorHandle.getHistoryState()
      : { canUndo: false, canRedo: false },
  );
  return () => {
    historyListeners.delete(listener);
  };
}

/**
 * Formats whichever MarkdownEditor most recently received focus (note body, TextBlock, or ListItemRow).
 * Returns true if an active editor handled the action, false otherwise.
 */
export function formatActiveMarkdownEditor(
  action: MarkdownFormatAction,
): boolean {
  if (!activeEditorHandle) return false;
  activeEditorHandle.format(action);
  return true;
}

export function undoActiveMarkdownEditor(): boolean {
  if (!activeEditorHandle) return false;
  activeEditorHandle.undo();
  return true;
}

export function redoActiveMarkdownEditor(): boolean {
  if (!activeEditorHandle) return false;
  activeEditorHandle.redo();
  return true;
}

export const MarkdownEditor = memo(
  forwardRef<
    MarkdownEditorHandle,
    {
      style?: TextStyle;
      defaultValue?: string;
      placeholder?: string;
      placeholderTextColor?: string;
      multiline?: boolean;
      onChangeText?: (text: string) => void;
      onBlur?: () => void;
      onFocus?: () => void;
      onKeyPress?: TextInputProps["onKeyPress"];
    }
  >(function MarkdownEditor(
    {
      defaultValue = "",
      style,
      placeholder,
      placeholderTextColor,
      multiline = true,
      onChangeText,
      onFocus,
      onBlur,
      onKeyPress,
    },
    ref,
  ) {
    const nativeRef = useRef<TextInputInstance>(null);
    const colors = useTheme();

    // Single source of truth inside MarkdownEditor: controlled `value={text}` avoids
    // RN 0.86 Fabric resetting EditText to defaultValue when selection/text updates
    // and avoids controlled<->uncontrolled paste clears. RN's TextInput skips native
    // commands during normal typing whenever `text === lastNativeText`.
    const [text, setText] = useState(defaultValue);
    const valueRef = useRef(defaultValue);
    const selectionRef = useRef<TextSelection>({
      start: defaultValue.length,
      end: defaultValue.length,
    });
    const pendingCursorRef = useRef<TextSelection | null>(null);
    const lastRangeRef = useRef<{ selection: TextSelection; at: number } | null>(
      null,
    );
    const isFocusedRef = useRef(false);
    const undoStackRef = useRef<HistoryEntry[]>([]);
    const redoStackRef = useRef<HistoryEntry[]>([]);
    const lastSnapshotAtRef = useRef(0);

    const pushHistorySnapshot = useCallback(
      (entry: HistoryEntry, force = false) => {
        const now = Date.now();
        const stack = undoStackRef.current;
        const last = stack[stack.length - 1];
        if (last && last.text === entry.text) return;
        if (!force && now - lastSnapshotAtRef.current < HISTORY_PAUSE_MS && stack.length > 0) {
          return;
        }
        stack.push(entry);
        if (stack.length > MAX_HISTORY_ENTRIES) {
          stack.shift();
        }
        redoStackRef.current = [];
        lastSnapshotAtRef.current = now;
        notifyHistoryListeners();
      },
      [],
    );

    const pushProgrammaticEdit = useCallback(
      (nextText: string, nextSelection: TextSelection) => {
        valueRef.current = nextText;
        selectionRef.current = nextSelection;
        pendingCursorRef.current = nextSelection;
        setText(nextText);
      },
      [],
    );

    // Apply programmatic cursor position immediately after TextInput commits `value={text}`
    useLayoutEffect(() => {
      const cursor = pendingCursorRef.current;
      if (cursor) {
        pendingCursorRef.current = null;
        nativeRef.current?.setSelection(cursor.start, cursor.end);
      }
    }, [text]);

    useEffect(() => {
      if (defaultValue !== valueRef.current && !isFocusedRef.current) {
        const end = defaultValue.length;
        undoStackRef.current = [];
        redoStackRef.current = [];
        lastRangeRef.current = null;
        pushProgrammaticEdit(defaultValue, { start: end, end });
        notifyHistoryListeners();
      }
    }, [defaultValue, pushProgrammaticEdit]);

    const handleRef = useRef<MarkdownEditorHandle | null>(null);
    useLayoutEffect(() => {
      handleRef.current = {
        focus: () => nativeRef.current?.focus(),
        getMarkdown: async () => valueRef.current,
        getHistoryState: () => ({
          canUndo: undoStackRef.current.length > 0,
          canRedo: redoStackRef.current.length > 0,
        }),
        format: (action: MarkdownFormatAction) => {
          const currentText = valueRef.current;
          let targetSelection = selectionRef.current;
          // On Android, tapping a toolbar button (e.g. Aa -> Bold) can collapse
          // TextInput's selection right before onPress fires. Recover the recent highlight.
          if (
            targetSelection.start === targetSelection.end &&
            lastRangeRef.current &&
            Date.now() - lastRangeRef.current.at < 2000 &&
            lastRangeRef.current.selection.end <= currentText.length
          ) {
            targetSelection = lastRangeRef.current.selection;
          }
          lastRangeRef.current = null;

          pushHistorySnapshot(
            { text: currentText, selection: targetSelection },
            true,
          );
          const result = applyMarkdownFormat(currentText, targetSelection, action);
          pushProgrammaticEdit(result.text, result.selection);
          onChangeText?.(result.text);
          nativeRef.current?.focus();
        },
        undo: () => {
          const prev = undoStackRef.current.pop();
          if (!prev) return;
          redoStackRef.current.push({
            text: valueRef.current,
            selection: selectionRef.current,
          });
          pushProgrammaticEdit(prev.text, prev.selection);
          onChangeText?.(prev.text);
          notifyHistoryListeners();
        },
        redo: () => {
          const next = redoStackRef.current.pop();
          if (!next) return;
          undoStackRef.current.push({
            text: valueRef.current,
            selection: selectionRef.current,
          });
          pushProgrammaticEdit(next.text, next.selection);
          onChangeText?.(next.text);
          notifyHistoryListeners();
        },
      };
    });

    const stableHandle = useMemo<MarkdownEditorHandle>(
      () => ({
        focus: () => handleRef.current?.focus(),
        getMarkdown: async () => (await handleRef.current?.getMarkdown()) ?? null,
        format: (action: MarkdownFormatAction) =>
          handleRef.current?.format(action),
        undo: () => handleRef.current?.undo(),
        redo: () => handleRef.current?.redo(),
        getHistoryState: () =>
          handleRef.current?.getHistoryState() ?? {
            canUndo: false,
            canRedo: false,
          },
      }),
      [],
    );

    useImperativeHandle(ref, () => stableHandle, [stableHandle]);

    useEffect(() => {
      return () => {
        if (activeEditorHandle === stableHandle) {
          activeEditorHandle = null;
          notifyHistoryListeners();
        }
      };
    }, [stableHandle]);

    const handleChangeText = useCallback(
      (nextText: string) => {
        if (nextText === valueRef.current) return;
        lastRangeRef.current = null;
        const prevText = valueRef.current;
        const delta = Math.abs(nextText.length - prevText.length);
        const boundary =
          delta > 1 ||
          nextText.endsWith(" ") ||
          nextText.endsWith("\n") ||
          undoStackRef.current.length === 0;
        pushHistorySnapshot(
          { text: prevText, selection: selectionRef.current },
          boundary,
        );

        if (multiline) {
          const smart = handleSmartListContinuation(prevText, nextText);
          if (smart) {
            pushProgrammaticEdit(smart.text, smart.selection);
            onChangeText?.(smart.text);
            return;
          }
        }
        valueRef.current = nextText;
        setText(nextText);
        onChangeText?.(nextText);
      },
      [multiline, onChangeText, pushHistorySnapshot, pushProgrammaticEdit],
    );

    const handleFocus = useCallback(() => {
      isFocusedRef.current = true;
      activeEditorHandle = stableHandle;
      notifyHistoryListeners();
      onFocus?.();
    }, [stableHandle, onFocus]);

    const handleBlur = useCallback(() => {
      isFocusedRef.current = false;
      onBlur?.();
    }, [onBlur]);

    return (
      <TextInput
        ref={nativeRef}
        value={text}
        placeholder={placeholder}
        placeholderTextColor={placeholderTextColor ?? colors.textSecondary}
        onChangeText={handleChangeText}
        onSelectionChange={(e) => {
          const next = e.nativeEvent.selection;
          selectionRef.current = next;
          if (next.start !== next.end) {
            lastRangeRef.current = { selection: next, at: Date.now() };
          }
        }}
        onBlur={handleBlur}
        onFocus={handleFocus}
        onKeyPress={onKeyPress}
        multiline={multiline}
        scrollEnabled={false}
        style={[
          editorStyle,
          style,
          {
            color: colors.foreground,
          },
        ]}
      />
    );
  }),
);
