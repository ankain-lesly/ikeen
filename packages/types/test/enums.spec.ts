import { expect, test } from 'bun:test';
import { BLOCK_TYPES, LIST_TYPES } from '../src/notes';
import { REMINDER_REPEATS } from '../src/reminders';
import { SHARE_ACCESS } from '../src/shares';
import { FEEDBACK_PLATFORMS, FEEDBACK_STATUSES } from '../src/feedback';
import { LIBRARY_MEDIA_KINDS, MEDIA_FOLDER_FILTERS, classifyMediaKind } from '../src/media';

// Wire-contract pins: changing these values breaks deployed mobile/desktop clients.
test('enum contracts are stable', () => {
  expect([...BLOCK_TYPES]).toEqual(['text', 'list', 'media']);
  expect([...LIST_TYPES]).toEqual(['checkbox', 'bullet', 'ordered']);
  expect([...REMINDER_REPEATS]).toEqual(['none', 'daily', 'weekly', 'monthly', 'yearly', 'custom', 'interval']);
  expect([...SHARE_ACCESS]).toEqual(['view', 'copy']);
  expect([...FEEDBACK_PLATFORMS]).toEqual(['web', 'mobile', 'desktop']);
  expect([...FEEDBACK_STATUSES]).toEqual(['open', 'resolved']);
  expect([...MEDIA_FOLDER_FILTERS]).toEqual(['generated', 'chat', 'notes', 'backgrounds']);
});

test('classifyMediaKind only returns declared kinds', () => {
  for (const m of ['image/png', 'video/mp4', 'audio/mp3', 'application/pdf', 'text/plain; charset=utf-8', 'application/zip', null, undefined]) {
    expect(LIBRARY_MEDIA_KINDS).toContain(classifyMediaKind(m));
  }
  expect(classifyMediaKind('Image/PNG; x=1')).toBe('image');
  expect(classifyMediaKind('application/zip')).toBe('other');
});
