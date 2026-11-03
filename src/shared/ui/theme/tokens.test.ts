// T1.17, NFR-09, R34: every text and background pair of the Catalog tokens meets WCAG AA
// (4.5:1 for normal text) in both themes.
import { describe, expect, it } from 'vitest';
import { contrastRatio } from './contrast';
import {
  HIGHLIGHT,
  STICKER_COLORS,
  STICKER_INK,
  STICKER_TONES,
  THEME_TOKENS,
  type ThemeTokens,
} from './tokens';

const AA = 4.5;

type TokenName = keyof ThemeTokens;

const TEXT_PAIRS: readonly (readonly [TokenName, TokenName])[] = [
  ['ink', 'bg'],
  ['ink', 'card'],
  ['ink', 'soft'],
  ['ink2', 'bg'],
  ['ink2', 'card'],
  ['ink2', 'soft'],
  ['ink3', 'bg'],
  ['ink3', 'card'],
  ['ink3', 'soft'],
  ['invInk', 'invBg'],
  ['dangerText', 'bg'],
  ['dangerText', 'card'],
  ['onDanger', 'dangerFill'],
];

describe.each(['light', 'dark'] as const)('the %s theme', (theme) => {
  const tokens = THEME_TOKENS[theme];

  it.each(TEXT_PAIRS)('keeps %s on %s at 4.5:1 or more', (text, background) => {
    expect(contrastRatio(tokens[text], tokens[background])).toBeGreaterThanOrEqual(AA);
  });
});

describe('theme-independent pairs', () => {
  it('keeps the highlight ink on the highlight at 4.5:1 or more', () => {
    expect(contrastRatio(HIGHLIGHT.ink, HIGHLIGHT.fill)).toBeGreaterThanOrEqual(AA);
  });

  it.each(STICKER_TONES)('keeps the sticker ink on the %s sticker at 4.5:1 or more', (tone) => {
    expect(contrastRatio(STICKER_INK, STICKER_COLORS[tone])).toBeGreaterThanOrEqual(AA);
  });

  it('has eight distinct sticker colors', () => {
    expect(new Set(Object.values(STICKER_COLORS)).size).toBe(8);
  });
});
