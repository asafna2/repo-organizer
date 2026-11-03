// D50, D51: the Catalog design tokens, the source of truth for their values. theme.css and
// states.css mirror them as CSS variables (theme-css.test.ts keeps both in step), and the
// contrast test (tokens.test.ts) checks every text and background pair against WCAG AA.
import type { ResolvedTheme } from './theme';

export interface ThemeTokens {
  readonly bg: string;
  readonly card: string;
  readonly ink: string;
  readonly ink2: string;
  readonly ink3: string;
  /** Strong frame lines: the header rule, control borders. */
  readonly frame: string;
  /** Thin 1px inner lines. */
  readonly line: string;
  readonly soft: string;
  readonly cardBorder: string;
  readonly invBg: string;
  readonly invInk: string;
  readonly dangerFill: string;
  /** Text on the danger fill. */
  readonly onDanger: string;
  /** Danger text on the page background. */
  readonly dangerText: string;
}

export const THEME_TOKENS: Readonly<Record<ResolvedTheme, ThemeTokens>> = {
  light: {
    bg: '#FFFFFF',
    card: '#FFFFFF',
    ink: '#0E0E0E',
    ink2: '#4D4D4D',
    ink3: '#666666',
    frame: '#0E0E0E',
    line: '#DADADA',
    soft: '#F3F3F3',
    cardBorder: '#0E0E0E',
    invBg: '#0E0E0E',
    invInk: '#FFFFFF',
    dangerFill: '#D42A18',
    onDanger: '#FFFFFF',
    dangerText: '#C0261A',
  },
  dark: {
    bg: '#111111',
    card: '#171717',
    ink: '#F2F2F2',
    ink2: '#B5B5B5',
    ink3: '#9A9A9A',
    frame: '#E6E6E6',
    line: '#2E2E2E',
    soft: '#1C1C1C',
    cardBorder: '#606060',
    invBg: '#F2F2F2',
    invInk: '#0E0E0E',
    dangerFill: '#D42A18',
    onDanger: '#FFFFFF',
    dangerText: '#FF7B6B',
  },
};

/**
 * D50: the one highlight color, with its fixed ink in both themes. Only states.css paints it,
 * for three states: selected, active and due today (highlight-scope.test.ts).
 */
export const HIGHLIGHT = { fill: '#D4FF3F', ink: '#0E0E0E' } as const;

export const STICKER_TONES = [
  'rose',
  'lilac',
  'mint',
  'butter',
  'orchid',
  'peach',
  'leaf',
  'sky',
] as const;

export type StickerTone = (typeof STICKER_TONES)[number];

/** Tag sticker fills. Sticker text and border use STICKER_INK in both themes. */
export const STICKER_COLORS: Readonly<Record<StickerTone, string>> = {
  rose: '#FFB3C1',
  lilac: '#C9B8FF',
  mint: '#9EE8DC',
  butter: '#FFE08A',
  orchid: '#F3B8F5',
  peach: '#FFC59E',
  leaf: '#B5EBA2',
  sky: '#AFCBFF',
};

export const STICKER_INK = '#0E0E0E';
