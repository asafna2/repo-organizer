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

  // Code review L1: Cyrillic, Greek and CJK letters are left to right, never "no letter".
  it.each([
    ['Cyrillic', 'Заметка о проекте'],
    ['Greek', 'Σημείωση για το έργο'],
    ['CJK', '项目笔记和链接'],
  ])('reads %s as left to right, also in a Hebrew interface', (_script, text) => {
    expect(textDirection(text, 'rtl')).toBe('ltr');
  });

  // Code review L1: paths, file names, package names and addresses are code, not words, so a
  // Hebrew note about them stays right to left.
  it('leaves code tokens out of the count, but not a word before a full stop', () => {
    const note = 'צריך לעדכן את src/features/inject/mount.ts ואת package.json ואת npm_install לפני';

    expect(textDirection(note, 'ltr')).toBe('rtl');
    expect(textDirection('Ship it today. Then rest.', 'rtl')).toBe('ltr');
  });

  // Code review M1 (round 3): the check runs on every keystroke of a note of up to 20,000
  // characters, so one long token without a mark must not take quadratic time.
  it('reads a 20,000-character token in under 50 ms', () => {
    const started = performance.now();

    const direction = textDirection('x'.repeat(20_000), 'rtl');

    expect(performance.now() - started).toBeLessThan(50);
    expect(direction).toBe('ltr');
  });

  it('still leaves a code token out among long words', () => {
    const note = `${'א'.repeat(3000)} ${'a.b'.repeat(2000)} ${'b'.repeat(2000)}`;

    expect(textDirection(note, 'ltr')).toBe('rtl');
  });
});
