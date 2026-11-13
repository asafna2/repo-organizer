// D60 (2026-11-13): the beginning of a note the panel of a repository page draws at once. A cut
// keeps a character whole: half of a surrogate pair would reach the page as a broken glyph, and the
// answer's schema counts UTF-16 units, so a cut by code points could pass its limit.
import { describe, expect, it } from 'vitest';
import { firstLine, textStart } from './text-start';

describe('textStart', () => {
  it('gives a short text whole, with its line breaks', () => {
    expect(textStart('A note\n\nwith lines', 500)).toBe('A note\n\nwith lines');
  });

  it('cuts a long text at the limit', () => {
    expect(textStart('x'.repeat(600), 500)).toBe('x'.repeat(500));
  });

  it('never splits a surrogate pair, and stays within the limit in UTF-16 units', () => {
    const text = `${'x'.repeat(499)}\u{1F600}rest`;

    const start = textStart(text, 500);

    expect(start).toBe('x'.repeat(499));
    expect(start.length).toBeLessThanOrEqual(500);
    expect(textStart(`${'x'.repeat(498)}\u{1F600}`, 500)).toBe(`${'x'.repeat(498)}\u{1F600}`);
  });

  // Code review L14: what the eye takes for one character (a family emoji joined by ZWJ, a letter
  // with a combining accent) stays whole or leaves whole.
  it('never splits a grapheme, a joined emoji or a letter with its accent', () => {
    const family = '\u{1F468}‍\u{1F469}‍\u{1F467}';
    const accent = 'é';

    expect(textStart(`${'x'.repeat(497)}${family}rest`, 500)).toBe('x'.repeat(497));
    expect(textStart(`${'x'.repeat(492)}${family}rest`, 500)).toBe(`${'x'.repeat(492)}${family}`);
    expect(textStart(`${'x'.repeat(499)}${accent}rest`, 500)).toBe('x'.repeat(499));
  });

  it('still cuts a text that is one grapheme longer than the limit', () => {
    const long = `e${'́'.repeat(600)}`;

    const start = textStart(long, 500);

    expect(start.length).toBe(500);
    expect(start.startsWith('e')).toBe(true);
  });
});

// D60: the note row shows the first line of the note that says something.
describe('firstLine', () => {
  it('gives the first line that has more than white space, trimmed', () => {
    expect(firstLine('First line\nSecond line')).toBe('First line');
    expect(firstLine('\n \t\n  The real start  \r\nmore')).toBe('The real start');
  });

  it('gives a text of one line whole, and nothing for white space only', () => {
    expect(firstLine('One line only')).toBe('One line only');
    expect(firstLine(' \n\t\r\n ')).toBe('');
    expect(firstLine('')).toBe('');
  });
});
