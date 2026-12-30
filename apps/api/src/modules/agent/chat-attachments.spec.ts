import { describe, expect, it, vi } from 'vitest';
import type { UIMessage } from 'ai';
import { prepareMessagesForModel } from './chat-attachments.js';

const ORIGIN = 'https://cdn.mediadock.test';

describe('prepareMessagesForModel', () => {
  it('dehydrates older user turns and passes latest image URLs untouched', async () => {
    const fetchImpl = vi.fn();
    const messages: UIMessage[] = [
      {
        id: 'u-1',
        role: 'user',
        parts: [
          {
            type: 'file',
            url: `${ORIGIN}/old.pdf`,
            mediaType: 'application/pdf',
            filename: 'old.pdf',
          },
          { type: 'text', text: 'Summarize this' },
        ],
      },
      {
        id: 'a-1',
        role: 'assistant',
        parts: [{ type: 'text', text: 'Done.' }],
      },
      {
        id: 'u-2',
        role: 'user',
        parts: [
          {
            type: 'file',
            url: `${ORIGIN}/photo.jpg`,
            mediaType: 'image/jpeg',
            filename: 'photo.jpg',
          },
          { type: 'text', text: 'What is in this photo?' },
        ],
      },
    ];

    const result = await prepareMessagesForModel(messages, {
      allowedMediaOrigin: ORIGIN,
      fetchImpl: fetchImpl as unknown as typeof globalThis.fetch,
    });

    expect(fetchImpl).not.toHaveBeenCalled();
    expect(result[0].parts[0]).toEqual({
      type: 'text',
      text: `[Previously attached pdf: "old.pdf" (url: ${ORIGIN}/old.pdf)]`,
    });
    expect(result[2].parts[0]).toEqual({
      type: 'file',
      url: `${ORIGIN}/photo.jpg`,
      mediaType: 'image/jpeg',
      filename: 'photo.jpg',
    });
  });

  it('inlines UTF-8 text files and base64-hydrates audio/pdf on the latest turn', async () => {
    const fetchImpl = vi.fn(async (url: string) => {
      if (url.endsWith('.md')) {
        const bytes = Buffer.from('# Hello\nWorld', 'utf-8');
        return new Response(bytes, { status: 200 });
      }
      const audioBytes = Buffer.from('FAKE_M4A');
      return new Response(audioBytes, { status: 200 });
    });

    const messages: UIMessage[] = [
      {
        id: 'u-1',
        role: 'user',
        parts: [
          {
            type: 'file',
            url: `${ORIGIN}/notes.md`,
            mediaType: 'text/markdown',
            filename: 'notes.md',
          },
          {
            type: 'file',
            url: `${ORIGIN}/voice.m4a`,
            mediaType: 'audio/mp4',
            filename: 'voice.m4a',
          },
        ],
      },
    ];

    const result = await prepareMessagesForModel(messages, {
      allowedMediaOrigin: ORIGIN,
      fetchImpl: fetchImpl as unknown as typeof globalThis.fetch,
    });

    expect(fetchImpl).toHaveBeenCalledTimes(2);
    expect(result[0].parts[0]).toEqual({
      type: 'text',
      text: '<attached_file name="notes.md">\n# Hello\nWorld\n</attached_file>',
    });
    expect(result[0].parts[1]).toEqual({
      type: 'file',
      url: `data:audio/mp4;base64,${Buffer.from('FAKE_M4A').toString('base64')}`,
      mediaType: 'audio/mp4',
      filename: 'voice.m4a',
    });
  });
});
