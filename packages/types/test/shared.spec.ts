import { describe, expect, test } from 'bun:test';
import { LIST_TYPES, normalizeListType } from '../src/notes';
import { parseBackground } from '../src/settings';

describe('normalizeListType', () => {
  test.each(LIST_TYPES)('keeps %s', (t) => expect(normalizeListType(t)).toBe(t));
  test.each([undefined, null, 5, 'nope'])('defaults %p to checkbox', (v) =>
    expect(normalizeListType(v)).toBe('checkbox'));
});

describe('parseBackground', () => {
  test('null for empty/malformed/non-object', () => {
    expect(parseBackground(null)).toBeNull();
    expect(parseBackground('')).toBeNull();
    expect(parseBackground('{bad')).toBeNull();
    expect(parseBackground('null')).toBeNull();
    expect(parseBackground('5')).toBeNull();
  });
  test('parses objects', () => {
    expect(parseBackground('{"type":"color","value":"#fff"}')).toEqual({ type: 'color', value: '#fff' });
  });
});
