import { describe, expect, test } from 'bun:test';
import { CHECKBOX_LINE_RE, parseJsonSafe } from '../src/blocks';

describe('CHECKBOX_LINE_RE', () => {
  test.each([
    ['- [x] done', 'x', 'done'],
    ['* [ ] todo', ' ', 'todo'],
    ['•[X] caps', 'X', 'caps'],
    ['[ ] bare', ' ', 'bare'],
  ])('matches %s', (line, mark, text) => {
    const m = line.match(CHECKBOX_LINE_RE);
    expect(m?.[1]).toBe(mark);
    expect(m?.[2]).toBe(text);
  });
  test('rejects plain bullets', () => {
    expect('- item'.match(CHECKBOX_LINE_RE)).toBeNull();
  });
});

describe('parseJsonSafe', () => {
  test('parses JSON strings', () => expect(parseJsonSafe('{"a":1}')).toEqual({ a: 1 }));
  test('passes non-strings through', () => {
    const v = [1];
    expect(parseJsonSafe(v)).toBe(v);
  });
  test('returns null for malformed JSON', () => expect(parseJsonSafe('{oops')).toBeNull());
});
