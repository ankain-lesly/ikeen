/** Matches a markdown checkbox line: `- [x] text`, `[ ] text`, `• [X] text`. */
export const CHECKBOX_LINE_RE = /^\s*[-*•]?\s*\[([ xX])\]\s*(.*)$/;

/** JSON.parse for persisted columns: non-strings pass through, malformed JSON yields null. */
export function parseJsonSafe(raw: unknown): unknown {
  if (typeof raw !== 'string') return raw;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}
