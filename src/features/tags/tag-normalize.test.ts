import { describe, expect, it } from 'vitest';
import { TAG_NAME_MAX, cleanTagName, normalizeTagName, parseTagName } from './tag-normalize';

const ACUTE = '́';
const QAMATS = 'ָ';
const RLM = '‏';

describe('cleanTagName', () => {
  it('composes the text (NFC), trims it and keeps single spaces', () => {
    expect(cleanTagName(`  cafe${ACUTE}   tools\t\n kit  `)).toBe('café tools kit');
  });

  it('keeps the case as typed', () => {
    expect(cleanTagName('React Native')).toBe('React Native');
  });

  it('keeps Hebrew letters and niqqud', () => {
    expect(cleanTagName(' כלים לפיתוח ')).toBe('כלים לפיתוח');
    expect(cleanTagName(`ש${QAMATS}לום`)).toBe(`ש${QAMATS}לום`);
  });

  it('drops invisible bidi marks and control characters', () => {
    expect(cleanTagName(`${RLM}react\u0007 ${RLM} hooks`)).toBe('react hooks');
  });

  // Review L3: every invisible format character (\p{Cf}) goes, as in search, so "ab" and "a<ZWSP>b"
  // are one tag. ZWNJ and ZWJ stay: they change Persian and Arabic words and emoji sequences.
  it('drops the other invisible format characters too, but keeps ZWNJ and ZWJ', () => {
    for (const invisible of ['​', '⁠', '­', '᠎', '⁡', '⁤']) {
      expect(cleanTagName(`a${invisible}b`)).toBe('ab');
    }
    expect(cleanTagName('می‌خواهم')).toBe('می‌خواهم');
    expect(cleanTagName('\u{1F468}‍\u{1F469}')).toBe('\u{1F468}‍\u{1F469}');
  });
});

describe('normalizeTagName', () => {
  it('lower-cases the clean name, so spellings of one tag compare equal', () => {
    expect(normalizeTagName('  React   Native ')).toBe('react native');
    expect(normalizeTagName(`CAFE${ACUTE}`)).toBe(normalizeTagName('café'));
  });

  it('leaves Hebrew as it is (it has no case)', () => {
    expect(normalizeTagName('ספריות UI')).toBe('ספריות ui');
  });
});

describe('parseTagName', () => {
  it('returns the clean name and its normalized form', () => {
    expect(parseTagName('  Self Hosted ')).toEqual({
      success: true,
      data: { name: 'Self Hosted', normalized: 'self hosted' },
    });
  });

  it('accepts a name of exactly 40 characters and refuses 41', () => {
    expect(TAG_NAME_MAX).toBe(40);
    expect(parseTagName('a'.repeat(40)).success).toBe(true);
    expect(parseTagName('א'.repeat(41))).toEqual({ success: false, error: 'too-long' });
  });

  it('counts the length after cleaning', () => {
    expect(parseTagName(`  ${'b'.repeat(40)}   `).success).toBe(true);
  });

  it('refuses a name that is empty after cleaning', () => {
    expect(parseTagName('')).toEqual({ success: false, error: 'empty' });
    expect(parseTagName(` \t ${RLM} `)).toEqual({ success: false, error: 'empty' });
  });
});
