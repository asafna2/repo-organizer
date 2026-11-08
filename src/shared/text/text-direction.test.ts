// Try-out 2026-11-08, round 2 (#14): `dir="auto"` follows the first strong letter, so a Hebrew note
// that starts with a Latin name was laid out left to right as a whole. A text is right to left
// when its Hebrew and Arabic letters are at least as many as its Latin ones; addresses do not
// count, and a text with no letter left takes the direction of the interface.
import { describe, expect, it } from 'vitest';
import { textDirection } from './text-direction';

describe('textDirection', () => {
  it('reads a Hebrew paragraph that starts with a Latin word as right to left', () => {
    const note = 'proveskit ב-GitHub הוא ארגון של חלליות קטנות, ויש בו ריפוזיטוריז ללמוד מהם.';

    expect(textDirection(note, 'ltr')).toBe('rtl');
  });

  it('reads an English sentence with one Hebrew word as left to right', () => {
    expect(textDirection('Remember to ask about the שבת schedule before the release.', 'rtl')).toBe(
      'ltr',
    );
  });

  it('gives digits and addresses alone the direction of the interface', () => {
    const text = '42 https://example.com/very/long/path?with=letters www.example.org 2026-11-08';

    expect(textDirection(text, 'rtl')).toBe('rtl');
    expect(textDirection(text, 'ltr')).toBe('ltr');
  });

  it('gives empty text the direction of the interface', () => {
    expect(textDirection('', 'rtl')).toBe('rtl');
    expect(textDirection('  \n ', 'ltr')).toBe('ltr');
  });

  it('keeps a Hebrew line with a long address right to left', () => {
    expect(textDirection('ראו https://github.com/example-org/a-long-repository-name', 'ltr')).toBe(
      'rtl',
    );
  });

  it('reads Arabic as right to left, and as many letters of each as right to left', () => {
    expect(textDirection('ملاحظة قصيرة', 'ltr')).toBe('rtl');
    expect(textDirection('ab אב', 'ltr')).toBe('rtl');
  });
});
