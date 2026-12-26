// D64: styles/tokens.css repeats the values of tokens.ts as --rn-* variables, set only where the
// new look is on: the light theme on :root[data-look='new'], the dark one for data-theme="dark"
// and, before data-theme is set, for a dark system. These checks keep the two identical.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { STICKER_TONES } from '@/shared/ui/theme/tokens';
import type { ResolvedTheme } from '@/shared/ui/theme/theme';
import { NEW_LOOK_FONTS, NEW_LOOK_TOKENS, NEW_LOOK_TONES, type NewLookTokens } from './tokens';

const css = readFileSync(new URL('./styles/tokens.css', import.meta.url), 'utf8').replace(
  /\/\*[\s\S]*?\*\//g,
  '',
);

const CSS_NAMES: Readonly<Record<keyof NewLookTokens, string>> = {
  ground: 'ground',
  panel: 'panel',
  panelTop: 'panel-top',
  raised: 'raised',
  raisedHi: 'raised-hi',
  overlay: 'overlay',
  card: 'card',
  ink: 'ink',
  ink2: 'ink-2',
  ink3: 'ink-3',
  onInk: 'on-ink',
  accent: 'accent',
  accent2: 'accent-2',
  accentInk: 'accent-ink',
  lateText: 'late-text',
  lateFill: 'late-fill',
  lateRing: 'late-ring',
  good: 'good',
  focus: 'focus',
  fill: 'fill',
  fillHi: 'fill-hi',
  field: 'field',
  line: 'line',
  line2: 'line-2',
  track: 'track',
  trackHi: 'track-hi',
  current: 'current',
  currentInk: 'current-ink',
  pressed: 'pressed',
  tile: 'tile',
  glassTop: 'glass-top',
  glassBottom: 'glass-bottom',
  glassTopHover: 'glass-top-hover',
  glassBottomHover: 'glass-bottom-hover',
  onGlass: 'on-glass',
  onGlass2: 'on-glass-2',
  onGlass3: 'on-glass-3',
  onGlassDue: 'on-glass-due',
  glassFill: 'glass-fill',
  chip: 'chip',
  onChip: 'on-chip',
};

const LIGHT = /:root\[data-look='new'\]/;
const DARK = /:root\[data-look='new'\]\[data-theme='dark'\]/;
const DARK_SYSTEM = /:root\[data-look='new'\]:not\(\[data-theme\]\)/;

/** The declarations of the first rule whose whole selector is `selector`. */
function ruleBody(text: string, selector: RegExp): string {
  const match = new RegExp(`(?:^|[}\\s])${selector.source}\\s*\\{`).exec(text);
  if (match === null) {
    throw new Error(`No rule for ${selector.source}`);
  }
  const start = match.index + match[0].length;
  return text.slice(start, text.indexOf('}', start));
}

/** Every --rn-* variable of a rule body, with its value as written. */
function variables(body: string): Readonly<Record<string, string>> {
  return Object.fromEntries(
    Array.from(body.matchAll(/--rn-([\w-]+):\s*([^;]+);/g), (match): [string, string] => [
      match[1] ?? '',
      (match[2] ?? '').trim(),
    ]),
  );
}

/** A color as tokens.ts writes it, in the case and spacing tokens.css uses. */
function cssColor(value: string): string {
  return value.startsWith('#') ? value.toLowerCase() : value;
}

function expected(theme: ResolvedTheme): Readonly<Record<string, string>> {
  const tokens = NEW_LOOK_TOKENS[theme];
  const colors = (Object.keys(CSS_NAMES) as (keyof NewLookTokens)[]).map(
    (key): readonly [string, string] => [CSS_NAMES[key], cssColor(tokens[key])],
  );
  const tones = STICKER_TONES.map((tone): readonly [string, string] => [
    `tone-${tone}`,
    cssColor(NEW_LOOK_TONES[theme][tone]),
  ]);
  return Object.fromEntries([...colors, ...tones]);
}

const darkMedia = css.slice(css.indexOf('@media (prefers-color-scheme: dark)'));

describe('the new look tokens.css', () => {
  it('defines the dark tokens for data-theme="dark"', () => {
    expect(variables(ruleBody(css, DARK))).toEqual(expected('dark'));
  });

  it('follows a dark system before data-theme is set, so the page opens without a flash', () => {
    expect(darkMedia).not.toBe(css);
    expect(variables(ruleBody(darkMedia, DARK_SYSTEM))).toEqual(expected('dark'));
  });

  it('defines the light tokens and the fonts where the new look is on', () => {
    expect(variables(ruleBody(css, LIGHT))).toEqual({
      ...expected('light'),
      font: NEW_LOOK_FONTS.text,
      latin: NEW_LOOK_FONTS.latin,
    });
  });
});
