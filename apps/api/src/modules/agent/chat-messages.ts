import {
  CHAT_ATTACHMENT_LIMITS,
  classifyChatAttachmentKind,
} from '@repo/utils/constants';
import type { FileUIPart, UIMessage } from 'ai';
import type { Prisma } from '../../generated/prisma/client.js';

const MAX_PARTS_JSON_CHARS = 200_000;

export type ChatMessageRow = {
  id: string;
  role: string;
  content: string;
  parts?: unknown | null;
  sequence: number;
  createdAt: Date;
};

function isPartLike(value: unknown): value is UIMessage['parts'][number] {
  return Boolean(
    value &&
      typeof value === 'object' &&
      'type' in value &&
      typeof (value as { type: unknown }).type === 'string',
  );
}

export function isAllowedMediaUrl(
  url: string,
  allowedMediaOrigin?: string,
): boolean {
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return false;
    }
    if (!allowedMediaOrigin) return true;
    return parsed.origin === new URL(allowedMediaOrigin).origin;
  } catch {
    return false;
  }
}

/**
 * AI SDK v7 still emits `rawInput` on output-error tool parts.
 * Replay and persistence must use `input` so the deprecation warning does not repeat.
 */
export function normalizeMessageParts(
  parts: UIMessage['parts'],
): UIMessage['parts'] {
  return parts.map((part) => {
    if (!part || typeof part !== 'object' || !('rawInput' in part)) {
      return part;
    }
    const record = part as UIMessage['parts'][number] & {
      rawInput?: unknown;
      input?: unknown;
    };
    const { rawInput, ...rest } = record;
    return {
      ...rest,
      input: record.input ?? rawInput,
    } as UIMessage['parts'][number];
  });
}

export function normalizeUiMessages(messages: UIMessage[]): UIMessage[] {
  return messages.map((message) => ({
    ...message,
    parts: normalizeMessageParts(message.parts ?? []),
  }));
}

/**
 * Extracts the latest user turn, keeping plain text plus up to MAX_ATTACHMENTS_PER_MESSAGE
 * validated file parts (SSRF-checked against allowedMediaOrigin).
 * Client tool or assistant parts are never trusted as model history.
 */
export function latestUserMessage(
  messages: UIMessage[],
  options?: { allowedMediaOrigin?: string },
): UIMessage | undefined {
  const lastUser = [...messages]
    .reverse()
    .find((message) => message.role === 'user');
  if (!lastUser) return undefined;

  const parts: UIMessage['parts'] = [];
  const textParts = Array.isArray(lastUser.parts)
    ? lastUser.parts
        .filter(
          (part): part is { type: 'text'; text: string } =>
            part?.type === 'text' && typeof part.text === 'string',
        )
        .map((part) => part.text)
        .join('\n')
        .trim()
    : '';

  if (textParts) {
    parts.push({ type: 'text', text: textParts });
  }

  let fileCount = 0;
  if (Array.isArray(lastUser.parts)) {
    for (const part of lastUser.parts) {
      if (fileCount >= CHAT_ATTACHMENT_LIMITS.MAX_ATTACHMENTS_PER_MESSAGE) {
        break;
      }
      if (part?.type !== 'file') continue;
      const filePart = part as Partial<FileUIPart>;
      if (
        typeof filePart.url !== 'string' ||
        typeof filePart.mediaType !== 'string' ||
        !classifyChatAttachmentKind(filePart.mediaType) ||
        !isAllowedMediaUrl(filePart.url, options?.allowedMediaOrigin)
      ) {
        continue;
      }
      parts.push({
        type: 'file',
        url: filePart.url,
        mediaType: filePart.mediaType,
        ...(typeof filePart.filename === 'string' && filePart.filename
          ? { filename: filePart.filename }
          : {}),
      });
      fileCount++;
    }
  }

  if (parts.length === 0) return undefined;

  return {
    id: lastUser.id,
    role: 'user',
    parts,
  };
}

/** Extracts plain text (or attachment fallback preview) from an AI SDK UIMessage. */
export function textFromMessage(message: UIMessage): string {
  if (!Array.isArray(message.parts)) return '';
  const text = message.parts
    .filter(
      (part): part is { type: 'text'; text: string } => part?.type === 'text',
    )
    .map((part) => part.text)
    .join('\n')
    .trim();
  if (text) return text;

  const fileParts = message.parts.filter(
    (part): part is FileUIPart => part?.type === 'file',
  );
  if (fileParts.length === 0) return '';

  const first = fileParts[0];
  const kind = classifyChatAttachmentKind(first.mediaType);
  if (kind === 'audio') return '[Audio message]';
  if (kind === 'image') {
    return fileParts.length > 1 ? `[${fileParts.length} images]` : '[Image]';
  }
  return first.filename ? `[File: ${first.filename}]` : '[File attachment]';
}

/**
 * Converts a persisted database row to an AI SDK UIMessage shape.
 * Ensures tools UI, citations, and content rehydrate cleanly.
 */
export function uiMessageFromRow(row: ChatMessageRow): UIMessage {
  const stored: UIMessage['parts'] = Array.isArray(row.parts)
    ? (row.parts.filter(isPartLike) as UIMessage['parts'])
    : [];

  const parts: UIMessage['parts'] = normalizeMessageParts(
    stored.length > 0
      ? stored
      : row.content.trim()
        ? [{ type: 'text', text: row.content }]
        : [],
  );

  return {
    id: row.id,
    role: row.role as UIMessage['role'],
    parts,
    ...(row.createdAt
      ? {
          metadata: {
            createdAt:
              row.createdAt instanceof Date
                ? row.createdAt.toISOString()
                : String(row.createdAt),
          },
        }
      : {}),
  };
}

/**
 * Converts an array of rows to valid UIMessages.
 */
export function uiMessagesFromRows(rows: ChatMessageRow[]): UIMessage[] {
  return rows.map(uiMessageFromRow).filter((message) => message.parts.length > 0);
}

/**
 * Prepares UIMessage parts for database JSON serialization safely.
 */
export function persistableParts(message: UIMessage): Prisma.InputJsonValue {
  try {
    const serialized = JSON.stringify(
      normalizeMessageParts(message.parts || []),
    );
    if (serialized.length > MAX_PARTS_JSON_CHARS) {
      const text = textFromMessage(message);
      return text ? [{ type: 'text', text }] : [];
    }
    return JSON.parse(serialized);
  } catch {
    const text = textFromMessage(message);
    return text ? [{ type: 'text', text }] : [];
  }
}
