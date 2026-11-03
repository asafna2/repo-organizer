// T1.17, D50: the highlight paints three states only (selected, active, due today). Outside
// tokens.ts (its value, for the contrast test) and states.css (the three state rules), nothing
// in src/ may use its color, its variables, a Tailwind utility for it or the HIGHLIGHT token.
import { describe, expect, it } from 'vitest';
import {
  findMatches,
  isTestFile,
  readSourceFile,
  readSourceFiles,
} from '../../../../tests/helpers/source-files';

const HOME = ['shared/ui/theme/tokens.ts', 'shared/ui/theme/states.css'];

const RULES: readonly (readonly [string, RegExp])[] = [
  ['the highlight color', /#d4ff3f/i],
  ['a highlight variable', /--ro-hl\b/],
  [
    'a highlight utility',
    /(?<![\w-])(?:[\w-]+:)*(?:bg|text|border|outline|ring|fill|stroke|shadow|decoration|accent|caret|from|via|to)-hl(?!\w)/,
  ],
  ['the HIGHLIGHT token', /\bHIGHLIGHT\b/],
];

const STATE_SELECTORS = [
  /\[data-selected='true'\]/,
  /\[data-state='active'\]/,
  /\[data-due='today'\]/,
];

const scanned = readSourceFiles(['.ts', '.tsx', '.css', '.html']).filter(
  (file) => !isTestFile(file.path) && !HOME.includes(file.path),
);

/** Selectors of the rules whose declarations use `needle` (comments removed). */
function selectorsUsing(css: string, needle: string): readonly string[] {
  return css
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .split('}')
    .map((chunk) => chunk.split('{'))
    .filter((parts) => (parts.at(-1) ?? '').includes(needle))
    .map((parts) => (parts.at(-2) ?? '').trim());
}

describe('the highlight scope', () => {
  it('scans the source tree', () => {
    expect(scanned.length).toBeGreaterThan(10);
  });

  it.each(RULES)('finds no use of %s outside its home', (_what, pattern) => {
    expect(findMatches(scanned, pattern)).toEqual([]);
  });

  it('paints only through the selected, active and due-today state selectors', () => {
    const selectors = selectorsUsing(readSourceFile('shared/ui/theme/states.css'), 'var(--ro-hl');

    expect(selectors.length).toBeGreaterThan(0);
    selectors.forEach((selector) => {
      expect(
        STATE_SELECTORS.some((state) => state.test(selector)),
        `"${selector}" paints the highlight outside the three states`,
      ).toBe(true);
    });
  });
});

describe('the highlight scanner itself', () => {
  const caught = (text: string) =>
    RULES.some(([, pattern]) => findMatches([{ path: 'x.tsx', text }], pattern).length > 0);

  it.each([
    'bg-[#D4FF3F]',
    "background: '#d4ff3f'",
    'bg-hl',
    'hover:text-hl',
    'aria-selected:border-hl',
    'shadow-hl-ink',
    'var(--ro-hl)',
    'fill-(--ro-hl-ink)',
    "import { HIGHLIGHT } from './tokens'",
  ])('catches %j', (text) => {
    expect(caught(text)).toBe(true);
  });

  it.each(['data-hl="selected"', 'bg-inv text-ink', 'highlights', 'the-hl-part', 'border-line'])(
    'leaves %j alone',
    (text) => {
      expect(caught(text)).toBe(false);
    },
  );
});
