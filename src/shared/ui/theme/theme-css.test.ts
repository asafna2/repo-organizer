// T1.17: theme.css and states.css repeat the values of tokens.ts as CSS variables. These checks
// keep the stylesheets and the tested tokens identical.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { ResolvedTheme } from './theme';
import { HIGHLIGHT, STICKER_COLORS, STICKER_INK, THEME_TOKENS, type ThemeTokens } from './tokens';

const themeCss = readFileSync(new URL('./theme.css', import.meta.url), 'utf8');
const statesCss = readFileSync(new URL('./states.css', import.meta.url), 'utf8');

const CSS_NAMES: Readonly<Record<keyof ThemeTokens, string>> = {
  bg: 'bg',
  card: 'card',
  ink: 'ink',
  ink2: 'ink2',
  ink3: 'ink3',
  frame: 'frame',
  line: 'line',
  soft: 'soft',
  cardBorder: 'card-border',
  invBg: 'inv-bg',
  invInk: 'inv-ink',
  dangerFill: 'danger-fill',
  onDanger: 'on-danger',
  dangerText: 'danger-text',
};

/** The declarations of the first rule whose selector matches, up to its closing brace. */
function ruleBody(css: string, selector: RegExp): string {
  const match = new RegExp(`${selector.source}\\s*\\{`).exec(css);
  if (match === null) {
    throw new Error(`No rule for ${selector.source}`);
  }
  const start = match.index + match[0].length;
  return css.slice(start, css.indexOf('}', start));
}

function colorVariables(body: string, prefix: string): Readonly<Record<string, string>> {
  const pattern = new RegExp(`--${prefix}([\\w-]+):\\s*(#[0-9a-f]{6})\\s*;`, 'gi');
  return Object.fromEntries(
    Array.from(body.matchAll(pattern), (match): [string, string] => [
      match[1] ?? '',
      (match[2] ?? '').toUpperCase(),
    ]),
  );
}

function expectedVariables(theme: ResolvedTheme): Readonly<Record<string, string>> {
  const tokens = THEME_TOKENS[theme];
  return Object.fromEntries(
    (Object.keys(CSS_NAMES) as (keyof ThemeTokens)[]).map((key) => [
      CSS_NAMES[key],
      tokens[key].toUpperCase(),
    ]),
  );
}

const DARK_MEDIA = themeCss.slice(themeCss.indexOf('@media (prefers-color-scheme: dark)'));

describe('theme.css', () => {
  it('defines the light tokens on :root', () => {
    expect(colorVariables(ruleBody(themeCss, /:root/), 'ro-')).toEqual(expectedVariables('light'));
  });

  it('defines the dark tokens for data-theme="dark"', () => {
    const body = ruleBody(themeCss, /:root\[data-theme=['"]dark['"]\]/);
    expect(colorVariables(body, 'ro-')).toEqual(expectedVariables('dark'));
  });

  it('follows a dark system before data-theme is set, so the page opens without a flash', () => {
    expect(DARK_MEDIA).not.toBe('');
    const body = ruleBody(DARK_MEDIA, /:root:not\(\[data-theme\]\)/);
    expect(colorVariables(body, 'ro-')).toEqual(expectedVariables('dark'));
  });

  it('sets the matching color-scheme for native controls', () => {
    expect(ruleBody(themeCss, /:root/)).toMatch(/color-scheme:\s*light;/);
    expect(ruleBody(themeCss, /:root\[data-theme=['"]dark['"]\]/)).toMatch(/color-scheme:\s*dark;/);
  });

  it('defines the sticker colors and their ink', () => {
    const stickers = colorVariables(themeCss, 'color-sticker-');
    expect(stickers).toEqual({
      ...Object.fromEntries(
        Object.entries(STICKER_COLORS).map(([tone, color]) => [tone, color.toUpperCase()]),
      ),
      ink: STICKER_INK,
    });
  });

  it('draws the focus ring in the frame color, whose contrast tokens.test.ts checks', () => {
    expect(ruleBody(themeCss, /:focus-visible/)).toMatch(/outline:\s*2px solid var\(--ro-frame\);/);
  });

  it('has no highlight, which lives in states.css only', () => {
    expect(themeCss.toUpperCase()).not.toContain(HIGHLIGHT.fill);
  });
});

describe('states.css', () => {
  it('holds the highlight color and its ink', () => {
    expect(colorVariables(ruleBody(statesCss, /:root/), 'ro-')).toEqual({
      hl: HIGHLIGHT.fill,
      'hl-ink': HIGHLIGHT.ink,
    });
  });
});
