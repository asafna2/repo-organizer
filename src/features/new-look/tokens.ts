// D64 (N7, N8, N11): the design tokens of the new look, the source of truth for their values. They
// come from the design (round 14, base.css), with the changes its checks asked for in the light
// theme: a darker accent-2, focus ring, ink-3, good green and mint, so each meets AA (or 3:1 for a
// mark) where it sits, and a firmer card glass, which keeps the vermilion follow-up text AA over
// the darkest cover now that the grid draws no backdrop blur (N6). Rounds 20 and 21 (base.css) set
// a lighter card glass and its hover; the follow-up text on it is a shade deeper in light and
// lighter in dark than the design's, so it stays AA there too. styles/tokens.css repeats them
// as --rn-* variables (tokens-css.test.ts keeps both in step), and tokens.test.ts checks each text
// and background pair in both themes, the text on a card's glass over the lightest and the darkest
// colour a cover paints included. A translucent token is written as rgba(); a check lays it over
// what sits under it.
import type { ResolvedTheme } from '@/shared/ui/theme/theme';
import type { StickerTone } from '@/shared/ui/theme/tokens';

export interface NewLookTokens {
  /** The page under everything; the sidebar sits on it. */
  readonly ground: string;
  /** The content panel, and the lit top of its gradient. */
  readonly panel: string;
  readonly panelTop: string;
  /** Raised surfaces: the details sheet, menus, popovers. */
  readonly raised: string;
  readonly raisedHi: string;
  readonly overlay: string;
  readonly card: string;
  readonly ink: string;
  readonly ink2: string;
  readonly ink3: string;
  /** Text on an ink fill (the ink button). */
  readonly onInk: string;
  /** The vermilion: marks and icons, the current row, the one surface that needs a hand. */
  readonly accent: string;
  /** The vermilion as text. */
  readonly accent2: string;
  /** The icons on the vermilion (the brand mark). */
  readonly accentInk: string;
  /** Round 18: the late count is a vermilion tint: its text, its fill and its ring. */
  readonly lateText: string;
  readonly lateFill: string;
  readonly lateRing: string;
  readonly good: string;
  readonly focus: string;
  readonly fill: string;
  readonly fillHi: string;
  readonly field: string;
  readonly line: string;
  readonly line2: string;
  readonly track: string;
  readonly trackHi: string;
  /** The current row of the sidebar, and its text and count (round 21: darker in light). */
  readonly current: string;
  readonly currentInk: string;
  /** The pressed button of a segmented toggle. */
  readonly pressed: string;
  /** The number tiles of the library head. */
  readonly tile: string;
  /** The glass of a poster card's body, at its top and at its foot, and the text on it. */
  readonly glassTop: string;
  readonly glassBottom: string;
  /** Round 20: the glass while the pointer is over the card. */
  readonly glassTopHover: string;
  readonly glassBottomHover: string;
  readonly onGlass: string;
  readonly onGlass2: string;
  readonly onGlass3: string;
  /** A follow-up or fork status on the glass. */
  readonly onGlassDue: string;
  /** A tag or pill on the glass. */
  readonly glassFill: string;
  /** The small glass chips on a cover (stars, source, folder, quick actions), in both themes. */
  readonly chip: string;
  readonly onChip: string;
}

export const NEW_LOOK_TOKENS: Readonly<Record<ResolvedTheme, NewLookTokens>> = {
  light: {
    ground: '#E9ECF1',
    panel: '#F7F8FA',
    panelTop: '#FFFFFF',
    raised: '#FFFFFF',
    raisedHi: '#EEF1F6',
    overlay: '#FFFFFF',
    card: '#FFFFFF',
    ink: '#0B0E14',
    ink2: '#4A5263',
    ink3: '#5B6375',
    onInk: '#FFFFFF',
    accent: '#F0441F',
    accent2: '#B52C0C',
    accentInk: '#FFFFFF',
    lateText: '#A3270A',
    lateFill: 'rgba(240, 68, 31, 0.12)',
    lateRing: 'rgba(240, 68, 31, 0.34)',
    good: '#11905D',
    focus: '#D93A18',
    fill: 'rgba(10, 14, 22, 0.05)',
    fillHi: 'rgba(10, 14, 22, 0.08)',
    field: 'rgba(10, 14, 22, 0.045)',
    line: 'rgba(10, 14, 22, 0.08)',
    line2: 'rgba(10, 14, 22, 0.15)',
    track: 'rgba(10, 14, 22, 0.1)',
    trackHi: 'rgba(10, 14, 22, 0.2)',
    current: 'rgba(255, 255, 255, 0.1)',
    currentInk: '#A3270A',
    pressed: 'rgba(255, 255, 255, 0.16)',
    tile: '#FFFFFF',
    glassTop: 'rgba(255, 255, 255, 0.8)',
    glassBottom: 'rgba(255, 255, 255, 0.94)',
    glassTopHover: 'rgba(255, 255, 255, 0.86)',
    glassBottomHover: 'rgba(255, 255, 255, 0.97)',
    onGlass: '#0B0E14',
    onGlass2: '#4A5263',
    onGlass3: '#4A5263',
    onGlassDue: '#A3270A',
    glassFill: 'rgba(10, 14, 22, 0.045)',
    chip: 'rgba(6, 8, 14, 0.58)',
    onChip: '#FFFFFF',
  },
  dark: {
    ground: '#05070C',
    panel: '#0F141E',
    panelTop: '#161D2B',
    raised: '#131925',
    raisedHi: '#1A2131',
    overlay: '#1D2535',
    card: '#121723',
    ink: '#F4F6FA',
    ink2: '#CED4DE',
    ink3: '#AEB7C6',
    onInk: '#0B0E14',
    accent: '#FF5B38',
    accent2: '#FF9478',
    accentInk: '#1A0602',
    lateText: '#FF9478',
    lateFill: 'rgba(255, 91, 56, 0.16)',
    lateRing: 'rgba(255, 91, 56, 0.34)',
    good: '#3AD69C',
    focus: '#FFB7A3',
    fill: 'rgba(255, 255, 255, 0.055)',
    fillHi: 'rgba(255, 255, 255, 0.085)',
    field: 'rgba(255, 255, 255, 0.05)',
    line: 'rgba(255, 255, 255, 0.07)',
    line2: 'rgba(255, 255, 255, 0.13)',
    track: 'rgba(255, 255, 255, 0.14)',
    trackHi: 'rgba(255, 255, 255, 0.24)',
    current: 'rgba(255, 255, 255, 0.1)',
    currentInk: '#FF9478',
    pressed: 'rgba(255, 255, 255, 0.16)',
    tile: 'rgba(255, 255, 255, 0.075)',
    glassTop: 'rgba(41, 52, 73, 0.78)',
    glassBottom: 'rgba(32, 41, 59, 0.965)',
    glassTopHover: 'rgba(46, 58, 81, 0.8)',
    glassBottomHover: 'rgba(36, 46, 65, 0.965)',
    onGlass: '#FFFFFF',
    onGlass2: 'rgba(255, 255, 255, 0.88)',
    onGlass3: 'rgba(255, 255, 255, 0.7)',
    onGlassDue: '#FFC0AC',
    glassFill: 'rgba(255, 255, 255, 0.11)',
    chip: 'rgba(6, 8, 14, 0.58)',
    onChip: '#FFFFFF',
  },
};

/**
 * The tag tones of the new look, by the tone key a tag stores (unchanged). N11: no purple shows,
 * so the design's lilac and orchid are drawn as steel and pink.
 */
export const NEW_LOOK_TONES: Readonly<
  Record<ResolvedTheme, Readonly<Record<StickerTone, string>>>
> = {
  light: {
    rose: '#D63D68',
    lilac: '#4C6B8F',
    mint: '#0B8574',
    butter: '#A87800',
    orchid: '#C93F7C',
    peach: '#CC5A1C',
    leaf: '#3F8F2A',
    sky: '#2F6BDC',
  },
  dark: {
    rose: '#FF8FAB',
    lilac: '#B3C6DC',
    mint: '#5FE0CC',
    butter: '#FFD56A',
    orchid: '#FF9FCF',
    peach: '#FFAD7B',
    leaf: '#A3E58E',
    sky: '#8FBAFF',
  },
};

/**
 * The lightest and the darkest colour a library cover paints under a card's glass: the lightest
 * spark of the cover ramps with the cover's light on it, and the deepest ink under its vignette.
 * The covers (covers/cover-color.ts) are checked to stay between the two.
 */
export const COVER_EXTREMES = { lightest: '#8ADCCE', darkest: '#030915' } as const;

/** The type of the new look: Rubik for Hebrew and text, Space Grotesk for Latin names and numbers. */
export const NEW_LOOK_FONTS = {
  text: "'Rubik', 'Segoe UI', system-ui, sans-serif",
  latin: "'Space Grotesk', 'Rubik', system-ui, sans-serif",
} as const;
