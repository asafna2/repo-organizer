import { describe, expect, it } from 'vitest';
import { languageColor, NEUTRAL_LANGUAGE, starCount, textDirection } from './poster-text';

describe('poster text', () => {
  it('writes star counts as GitHub does', () => {
    expect(starCount(0)).toBe('0');
    expect(starCount(950)).toBe('950');
    expect(starCount(96_214)).toBe('96.2K');
    expect(starCount(152_000)).toBe('152K');
    expect(starCount(1_250_000)).toBe('1.3M');
    expect(starCount(-3)).toBe('0');
  });

  it('tells the direction of a text by its first letter', () => {
    expect(textDirection('Virtual whiteboard')).toBe('ltr');
    expect(textDirection('לוח ציור וירטואלי')).toBe('rtl');
    expect(textDirection('2024: כלים')).toBe('rtl');
    expect(textDirection('(beta) כלי')).toBe('ltr');
    expect(textDirection('أداة')).toBe('rtl');
    expect(textDirection('123 ...')).toBe('ltr');
    expect(textDirection('')).toBe('ltr');
  });

  it('colours the common languages and keeps purple out', () => {
    expect(languageColor('TypeScript')).toBe('#3178c6');
    expect(languageColor('CSS')).toBe(NEUTRAL_LANGUAGE);
    expect(languageColor('toString')).toBe(NEUTRAL_LANGUAGE);
  });
});
