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
import { INJECT_CSS } from '../../../features/inject/inject-styles';

// The injected UI on github.com cannot use states.css (closed shadow roots take their styles from
// one constructed sheet, D53): its stylesheet is the third home, held to the same state check.
const HOME = [
  'shared/ui/theme/tokens.ts',
  'shared/ui/theme/states.css',
  'features/inject/inject-styles.ts',
];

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

/** The comma-separated parts of a selector list, ignoring commas inside () and []. */
function splitTopLevel(list: string): readonly string[] {
  let depth = 0;
  let start = 0;
  let parts: readonly string[] = [];
  Array.from(list).forEach((char, index) => {
    if (char === '(' || char === '[') {
      depth += 1;
    } else if (char === ')' || char === ']') {
      depth -= 1;
    } else if (char === ',' && depth === 0) {
      parts = [...parts, list.slice(start, index)];
      start = index + 1;
    }
  });
  return [...parts, list.slice(start)].map((part) => part.trim()).filter((part) => part !== '');
}

/** The index of the parenthesis that closes the one opened just before `from`. */
function closingParen(text: string, from: number): number {
  let depth = 1;
  const index = Array.from(text.slice(from)).findIndex((char) => {
    depth += char === '(' ? 1 : char === ')' ? -1 : 0;
    return depth === 0;
  });
  return index === -1 ? text.length : from + index;
}

const NOT_GROUP = /:not\((?:[^()]|\([^()]*\))*\)/g;
const MATCH_GROUP = /:(?:is|where|matches)\(/;

/** Each way a selector can match: :is() and :where() expanded, :not() dropped. */
function alternatives(selector: string): readonly string[] {
  const positive = selector.replace(NOT_GROUP, '');
  const group = MATCH_GROUP.exec(positive);
  if (group === null) {
    return [positive];
  }
  const open = group.index + group[0].length;
  const close = closingParen(positive, open);
  return splitTopLevel(positive.slice(open, close)).flatMap((option) =>
    alternatives(`${positive.slice(0, group.index)}${option}${positive.slice(close + 1)}`),
  );
}

/** Every selector, alternative by alternative, that paints the highlight without a state. */
function paintsOutsideStates(css: string): readonly string[] {
  return selectorsUsing(css, 'var(--ro-hl')
    .flatMap(splitTopLevel)
    .flatMap(alternatives)
    .filter((selector) => !STATE_SELECTORS.some((state) => state.test(selector)));
}

describe('the highlight scope', () => {
  it('scans the source tree', () => {
    expect(scanned.length).toBeGreaterThan(10);
  });

  it.each(RULES)('finds no use of %s outside its home', (_what, pattern) => {
    expect(findMatches(scanned, pattern)).toEqual([]);
  });

  it('paints only through the selected, active and due-today state selectors', () => {
    const css = readSourceFile('shared/ui/theme/states.css');

    expect(selectorsUsing(css, 'var(--ro-hl').length).toBeGreaterThan(0);
    expect(paintsOutsideStates(css)).toEqual([]);
  });

  // D59 (try-out 2026-11-12): the panel of a repository page marks "In your library" as the
  // active state, ink on the highlight.
  it('paints the injected UI only through the due-today and active states', () => {
    expect(selectorsUsing(INJECT_CSS, 'var(--ro-hl')).toEqual([
      ".ro-due[data-due='today']",
      ".ro-state-part[data-state='active']",
    ]);
    expect(paintsOutsideStates(INJECT_CSS)).toEqual([]);
  });
});

describe('the highlight state check itself', () => {
  it.each([
    [
      'an extra selector in the list',
      "[data-hl='due-today']:is([data-due='today']),\n.toolbar button { color: var(--ro-hl); }",
      ['.toolbar button'],
    ],
    [
      'a state inside :not()',
      "body:not([data-selected='true']) h1 { color: var(--ro-hl-ink); }",
      ['body h1'],
    ],
    [
      'an :is() alternative without a state',
      "[data-hl='selected']:is([data-selected='true'], .card) { background: var(--ro-hl); }",
      ["[data-hl='selected'].card"],
    ],
  ])('rejects %s', (_what, css, offending) => {
    expect(paintsOutsideStates(css)).toEqual(offending);
  });

  it('accepts states in a list, in each :is() alternative and next to :root:not()', () => {
    const css =
      "[data-hl='active']:is([data-state='active'], [data-state='active'] *),\n" +
      "[data-hl='due-today'][data-due='today'] { color: var(--ro-hl-ink); }\n" +
      "@media (prefers-color-scheme: dark) { :root:not([data-theme]) [data-hl='selected-frame']" +
      "[data-selected='true'] { border-color: var(--ro-hl); } }";

    expect(paintsOutsideStates(css)).toEqual([]);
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
