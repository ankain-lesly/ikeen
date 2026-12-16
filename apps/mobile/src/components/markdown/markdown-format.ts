export type MarkdownFormatAction =
  | "bold"
  | "italic"
  | "heading"
  | "list"
  | "checklist"
  | "code"
  | "quote";

export interface TextSelection {
  start: number;
  end: number;
}

export interface FormatResult {
  text: string;
  selection: TextSelection;
}

function toggleInlineWrap(
  text: string,
  selection: TextSelection,
  marker: string,
): FormatResult {
  const start = Math.max(0, Math.min(selection.start, text.length));
  const end = Math.max(start, Math.min(selection.end, text.length));
  const len = marker.length;

  // Unwrap if markers immediately surround the selection
  if (
    start >= len &&
    text.slice(start - len, start) === marker &&
    text.slice(end, end + len) === marker
  ) {
    const nextText =
      text.slice(0, start - len) + text.slice(start, end) + text.slice(end + len);
    return {
      text: nextText,
      selection: { start: start - len, end: end - len },
    };
  }

  // Unwrap if the selected text itself starts and ends with the marker
  const selected = text.slice(start, end);
  if (
    selected.length >= len * 2 &&
    selected.startsWith(marker) &&
    selected.endsWith(marker)
  ) {
    const inner = selected.slice(len, selected.length - len);
    const nextText = text.slice(0, start) + inner + text.slice(end);
    return {
      text: nextText,
      selection: { start, end: start + inner.length },
    };
  }

  // Wrap selection (or insert empty pair and place cursor between markers)
  const nextText =
    text.slice(0, start) + marker + selected + marker + text.slice(end);
  return {
    text: nextText,
    selection: {
      start: start + len,
      end: end + len,
    },
  };
}

function toggleLinePrefix(
  text: string,
  selection: TextSelection,
  prefix: string,
): FormatResult {
  const start = Math.max(0, Math.min(selection.start, text.length));
  const end = Math.max(start, Math.min(selection.end, text.length));

  const lineStart = text.lastIndexOf("\n", Math.max(0, start - 1)) + 1;
  const lineEndIdx = text.indexOf("\n", end);
  const blockEnd = lineEndIdx === -1 ? text.length : lineEndIdx;

  const block = text.slice(lineStart, blockEnd);
  const lines = block.split("\n");
  const allPrefixed = lines.every((line) => line.startsWith(prefix));

  const transformedLines = allPrefixed
    ? lines.map((line) => line.slice(prefix.length))
    : lines.map((line) => (line.startsWith(prefix) ? line : prefix + line));

  const nextBlock = transformedLines.join("\n");
  const nextText = text.slice(0, lineStart) + nextBlock + text.slice(blockEnd);

  const firstLineDelta = allPrefixed
    ? -prefix.length
    : lines[0]?.startsWith(prefix)
      ? 0
      : prefix.length;
  const totalDelta = nextBlock.length - block.length;

  return {
    text: nextText,
    selection: {
      start: Math.max(lineStart, start + firstLineDelta),
      end: Math.max(lineStart, end + totalDelta),
    },
  };
}

/**
 * Applies a markdown formatting action using the active cursor/selection.
 * Never strips existing markdown syntax.
 */
export function applyMarkdownFormat(
  text: string,
  selection: TextSelection,
  action: MarkdownFormatAction,
): FormatResult {
  const start = Math.max(0, Math.min(selection.start, text.length));
  const end = Math.max(start, Math.min(selection.end, text.length));

  switch (action) {
    case "bold":
      return toggleInlineWrap(text, { start, end }, "**");
    case "italic":
      return toggleInlineWrap(text, { start, end }, "*");
    case "code": {
      const selected = text.slice(start, end);
      if (selected.includes("\n")) {
        const before = text.slice(0, start);
        const after = text.slice(end);
        const fenceOpen = before.length > 0 && !before.endsWith("\n") ? "\n```\n" : "```\n";
        const fenceClose = after.length > 0 && !after.startsWith("\n") ? "\n```\n" : "\n```";
        const nextText = before + fenceOpen + selected + fenceClose + after;
        return {
          text: nextText,
          selection: {
            start: start + fenceOpen.length,
            end: end + fenceOpen.length,
          },
        };
      }
      return toggleInlineWrap(text, { start, end }, "`");
    }
    case "heading":
      return toggleLinePrefix(text, { start, end }, "## ");
    case "quote":
      return toggleLinePrefix(text, { start, end }, "> ");
    case "list":
      return toggleLinePrefix(text, { start, end }, "- ");
    case "checklist":
      return toggleLinePrefix(text, { start, end }, "- [ ] ");
  }
}

/**
 * Detects a single newline insertion after a list or checklist line and either:
 * - auto-inserts the next list/checklist marker if the previous line had content, or
 * - strips the empty marker to cleanly exit the list when pressing Enter on an empty item.
 */
export function handleSmartListContinuation(
  prevText: string,
  nextText: string,
): FormatResult | null {
  if (nextText.length !== prevText.length + 1) return null;

  // Find the single inserted character index
  let insertIdx = 0;
  while (
    insertIdx < prevText.length &&
    prevText.charCodeAt(insertIdx) === nextText.charCodeAt(insertIdx)
  ) {
    insertIdx++;
  }

  if (nextText[insertIdx] !== "\n") return null;
  if (prevText.slice(insertIdx) !== nextText.slice(insertIdx + 1)) return null;

  const lineStart = prevText.lastIndexOf("\n", Math.max(0, insertIdx - 1)) + 1;
  const currentLine = prevText.slice(lineStart, insertIdx);

  // Match checklist (- [ ] or - [x] or * [ ])
  const checklistMatch = /^(\s*)([-*])\s+\[[ xX]\]\s(.*)$/.exec(currentLine);
  if (checklistMatch) {
    const [, indent, bullet, body] = checklistMatch;
    if (body.trim().length === 0) {
      // Empty checklist item -> remove prefix and exit list
      const result = prevText.slice(0, lineStart) + prevText.slice(insertIdx);
      return { text: result, selection: { start: lineStart, end: lineStart } };
    }
    const prefix = `${indent}${bullet} [ ] `;
    const result =
      nextText.slice(0, insertIdx + 1) + prefix + nextText.slice(insertIdx + 1);
    const cursor = insertIdx + 1 + prefix.length;
    return { text: result, selection: { start: cursor, end: cursor } };
  }

  // Match unordered list (- or *)
  const bulletMatch = /^(\s*)([-*])\s(.*)$/.exec(currentLine);
  if (bulletMatch) {
    const [, indent, bullet, body] = bulletMatch;
    if (body.trim().length === 0) {
      const result = prevText.slice(0, lineStart) + prevText.slice(insertIdx);
      return { text: result, selection: { start: lineStart, end: lineStart } };
    }
    const prefix = `${indent}${bullet} `;
    const result =
      nextText.slice(0, insertIdx + 1) + prefix + nextText.slice(insertIdx + 1);
    const cursor = insertIdx + 1 + prefix.length;
    return { text: result, selection: { start: cursor, end: cursor } };
  }

  // Match ordered list (1. , 2. , ...)
  const orderedMatch = /^(\s*)(\d+)\.\s(.*)$/.exec(currentLine);
  if (orderedMatch) {
    const [, indent, numStr, body] = orderedMatch;
    if (body.trim().length === 0) {
      const result = prevText.slice(0, lineStart) + prevText.slice(insertIdx);
      return { text: result, selection: { start: lineStart, end: lineStart } };
    }
    const nextNum = parseInt(numStr, 10) + 1;
    const prefix = `${indent}${nextNum}. `;
    const result =
      nextText.slice(0, insertIdx + 1) + prefix + nextText.slice(insertIdx + 1);
    const cursor = insertIdx + 1 + prefix.length;
    return { text: result, selection: { start: cursor, end: cursor } };
  }

  return null;
}
