import {
  classifyChatAttachmentKind,
  getChatAttachmentMaxBytes,
} from '@repo/utils/constants';
import type { FileUIPart, UIMessage } from 'ai';
import { isAllowedMediaUrl } from './chat-messages.js';

interface AttachmentHydrateLogger {
  warn(message: string): void;
}

export interface PrepareModelMessagesOptions {
  allowedMediaOrigin?: string;
  logger?: AttachmentHydrateLogger;
  fetchImpl?: typeof globalThis.fetch;
}

const TEXT_FETCH_TIMEOUT_MS = 5_000;
const BINARY_FETCH_TIMEOUT_MS = 10_000;

async function fetchMediadockBuffer(
  url: string,
  maxBytes: number,
  timeoutMs: number,
  fetchImpl: typeof globalThis.fetch,
): Promise<Buffer> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetchImpl(url, { signal: controller.signal });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    const contentLength = Number(res.headers.get('content-length') ?? 0);
    if (contentLength > maxBytes) {
      throw new Error(`Attachment exceeds ${maxBytes} bytes`);
    }
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.byteLength > maxBytes) {
      throw new Error(`Attachment exceeds ${maxBytes} bytes`);
    }
    return buf;
  } finally {
    clearTimeout(timer);
  }
}

function dehydrateFilePart(part: FileUIPart): UIMessage['parts'][number] {
  const kind = classifyChatAttachmentKind(part.mediaType) ?? 'file';
  const label = part.filename ? `"${part.filename}"` : kind;
  return {
    type: 'text',
    text: `[Previously attached ${kind}: ${label} (url: ${part.url})]`,
  };
}

async function hydrateLatestFilePart(
  part: FileUIPart,
  options: PrepareModelMessagesOptions,
): Promise<UIMessage['parts'][number]> {
  const kind = classifyChatAttachmentKind(part.mediaType);
  if (!kind || !isAllowedMediaUrl(part.url, options.allowedMediaOrigin)) {
    return dehydrateFilePart(part);
  }

  // Images pass through directly as HTTPS URLs (zero server download/RAM)
  if (kind === 'image') {
    return part;
  }

  const fetchImpl = options.fetchImpl ?? globalThis.fetch;
  const maxBytes = getChatAttachmentMaxBytes(kind);
  const timeoutMs =
    kind === 'text' ? TEXT_FETCH_TIMEOUT_MS : BINARY_FETCH_TIMEOUT_MS;

  try {
    const buffer = await fetchMediadockBuffer(
      part.url,
      maxBytes,
      timeoutMs,
      fetchImpl,
    );

    if (kind === 'text') {
      const content = buffer.toString('utf-8');
      const name = part.filename || 'attachment.txt';
      return {
        type: 'text',
        text: `<attached_file name="${name}">\n${content}\n</attached_file>`,
      };
    }

    // PDF and Audio: OpenRouter requires audio as base64 data URI (throws on URLs)
    const cleanMime = part.mediaType.trim().toLowerCase().split(';')[0];
    const dataUrl = `data:${cleanMime};base64,${buffer.toString('base64')}`;
    return {
      ...part,
      mediaType: cleanMime,
      url: dataUrl,
    };
  } catch (err) {
    const reason = err instanceof Error ? err.message : 'unknown error';
    options.logger?.warn(
      `[ChatAttachments] Failed to hydrate ${kind} (${part.filename ?? part.url}): ${reason}`,
    );
    return {
      type: 'text',
      text: `[Attachment unavailable: ${part.filename ?? kind}]`,
    };
  }
}

/**
 * Prepares persisted UIMessages for the LLM call:
 * - Older user turns have file parts dehydrated to compact 1-line text refs (80-90% token savings).
 * - Only the latest user turn hydrates text (UTF-8 inline) and audio/PDF (base64 data URI).
 * - Persisted Postgres messages remain untouched (compact Mediadock URLs only).
 */
export async function prepareMessagesForModel(
  messages: UIMessage[],
  options: PrepareModelMessagesOptions = {},
): Promise<UIMessage[]> {
  let latestUserIdx = -1;
  for (let i = messages.length - 1; i >= 0; i--) {
    if (messages[i]?.role === 'user') {
      latestUserIdx = i;
      break;
    }
  }

  return Promise.all(
    messages.map(async (message, idx) => {
      if (message.role !== 'user' || !Array.isArray(message.parts)) {
        return message;
      }
      const hasFile = message.parts.some((p) => p?.type === 'file');
      if (!hasFile) return message;

      const isLatestUser = idx === latestUserIdx;
      const nextParts = await Promise.all(
        message.parts.map((part) => {
          if (part?.type !== 'file') return part;
          const filePart = part as FileUIPart;
          return isLatestUser
            ? hydrateLatestFilePart(filePart, options)
            : dehydrateFilePart(filePart);
        }),
      );

      return { ...message, parts: nextParts };
    }),
  );
}
