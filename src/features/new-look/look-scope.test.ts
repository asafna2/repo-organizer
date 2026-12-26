// D64 (N5, N6, N7): the new look lives beside today's look without touching it. Every rule of its
// stylesheets is scoped to it: a selector with an .rn- class, or the look on the dashboard's own
// page ([data-look='new'] with [data-page='dashboard']). The popup and the options page carry
// the look too and load the same styles, so a selector scoped by the look alone, like a :root
// rule, sets only --rn-* variables (review J). Nothing loads from a data: URL (the CSP forbids
// it), the highlight of today's look (D50) and its state attributes never reach a new part, the
// poster cards draw no backdrop blur (only the one reminder of today's panel does, round 24), and
// the fonts of the new look are named only by its own stylesheets.
import { readdirSync, readFileSync } from 'node:fs';
import { extname, join, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { isTestFile, readSourceFiles } from '../../../tests/helpers/source-files';

const ROOT = fileURLToPath(new URL('.', import.meta.url));

interface StyleRule {
  readonly file: string;
  readonly selectors: readonly string[];
  readonly body: string;
}

function filesIn(extensions: readonly string[]): readonly { path: string; text: string }[] {
  return readdirSync(ROOT, { recursive: true, encoding: 'utf8' })
    .map((path) => path.split(sep).join('/'))
    .filter((path) => extensions.includes(extname(path)) && !isTestFile(path))
    .map((path) => ({ path, text: readFileSync(join(ROOT, path), 'utf8') }));
}

/** The comma-separated parts of a selector list, ignoring commas inside () and []. */
function splitSelectors(list: string): readonly string[] {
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

/** The index just past the brace that closes the block opened at `open`. */
function blockEnd(text: string, open: number): number {
  let depth = 0;
  for (let index = open; index < text.length; index += 1) {
    if (text[index] === '{') {
      depth += 1;
    } else if (text[index] === '}') {
      depth -= 1;
      if (depth === 0) {
        return index + 1;
      }
    }
  }
  throw new Error('A block of the stylesheet is never closed.');
}

const GROUPING = /^@(?:media|supports|layer|container)\b/;

/**
 * The style rules of a stylesheet, inside @media, @supports, @layer and @container too. A
 * statement before a block (`@import ...;`) is not part of its selector.
 */
function styleRules(file: string, text: string): readonly StyleRule[] {
  const open = text.indexOf('{');
  if (open === -1) {
    return [];
  }
  const prelude = (text.slice(0, open).split(';').at(-1) ?? '').trim();
  const end = blockEnd(text, open);
  const body = text.slice(open + 1, end - 1);
  const rest = styleRules(file, text.slice(end));
  if (GROUPING.test(prelude)) {
    return [...styleRules(file, body), ...rest];
  }
  if (prelude.startsWith('@')) {
    return rest;
  }
  if (body.includes('{')) {
    throw new Error(`${file}: nested rules under ${prelude} are not allowed`);
  }
  return [{ file, selectors: splitSelectors(prelude), body }, ...rest];
}

const SHEETS = filesIn(['.css']).map((file) => ({
  ...file,
  text: file.text.replace(/\/\*[\s\S]*?\*\//g, ''),
}));
const RULES = SHEETS.flatMap((sheet) => styleRules(sheet.path, sheet.text));
const SCRIPTS = filesIn(['.ts', '.tsx']);

const RN_CLASS = /\.rn-[\w-]/;
const LOOK = /\[data-look=(?:'new'|"new")\]/;
const DASHBOARD = /\[data-page=(?:'dashboard'|"dashboard")\]/;

/** An .rn- class, or the new look on the dashboard's own page. */
function scoped(selector: string): boolean {
  return RN_CLASS.test(selector) || (LOOK.test(selector) && DASHBOARD.test(selector));
}

/** The declarations of a rule's body. */
function declarationsOf(rule: StyleRule): readonly string[] {
  return rule.body
    .split(';')
    .map((part) => part.trim())
    .filter((part) => part !== '');
}
const STATE_ATTRIBUTE = /data-(?:hl|selected|state|due)\b/;

describe('the scope of the new look', () => {
  it('finds its stylesheets, so the checks below are not empty', () => {
    expect(SHEETS.map((sheet) => sheet.path)).toContain('styles/tokens.css');
    expect(RULES.length).toBeGreaterThan(0);
  });

  it('reads nested blocks and selector lists the way a browser does', () => {
    const rules = styleRules('sample.css', "@media (x) { .rn-a, [data-look='new'] b { c: d; } }");
    expect(rules).toEqual([
      { file: 'sample.css', selectors: ['.rn-a', "[data-look='new'] b"], body: ' c: d; ' },
    ]);
    expect(styleRules('s.css', "@import 'a.css'; .rn-b { c: d; }")[0]?.selectors).toEqual([
      '.rn-b',
    ]);
    expect(styleRules('f.css', '@font-face { a: b; } .rn-c { d: e; }')).toHaveLength(1);
    expect(splitSelectors(':is(.a, .b), .c')).toEqual([':is(.a, .b)', '.c']);
    expect(() => styleRules('nested.css', '.rn-a { .b { c: d; } }')).toThrow(/nested/);
  });

  it('scopes every selector to the new look, or to the look for its variables', () => {
    const unscoped = RULES.flatMap((rule) =>
      rule.selectors
        .filter((selector) => !scoped(selector) && !LOOK.test(selector))
        .map((selector) => `${rule.file}: ${selector}`),
    );
    expect(unscoped).toEqual([]);
  });

  it('lets a selector scoped by the look alone set only --rn-* variables', () => {
    const declarations = RULES.filter((rule) =>
      rule.selectors.some((selector) => LOOK.test(selector) && !scoped(selector)),
    )
      .flatMap((rule) => declarationsOf(rule).map((declaration) => `${rule.file}: ${declaration}`))
      .filter((declaration) => !declaration.split(': ').slice(1).join(': ').startsWith('--rn-'));
    expect(declarations).toEqual([]);
    expect(scoped("html[data-look='new'] body")).toBe(false);
    expect(scoped("html[data-look='new'][data-page='dashboard'] body")).toBe(true);
    expect(scoped("html[data-page='dashboard'] body")).toBe(false);
  });

  it('sets only --rn-* variables on :root', () => {
    const declarations = RULES.filter((rule) => rule.selectors.some((s) => s.includes(':root')))
      .flatMap((rule) => rule.body.split(';').map((part) => part.trim()))
      .filter((declaration) => declaration !== '' && !declaration.startsWith('--rn-'));
    expect(declarations).toEqual([]);
  });

  it('loads nothing from a data: URL and never names the highlight of today', () => {
    SHEETS.forEach((sheet) => {
      expect(sheet.text, sheet.path).not.toMatch(/url\(\s*['"]?data:/i);
      expect(sheet.text, sheet.path).not.toMatch(/--ro-hl\b|#d4ff3f/i);
    });
  });

  it('never selects the state attributes that today paints in the highlight', () => {
    const selectors = RULES.flatMap((rule) => rule.selectors);
    expect(selectors.filter((selector) => STATE_ATTRIBUTE.test(selector))).toEqual([]);
  });

  it('never writes those state attributes, or the highlight, from its components', () => {
    const found = SCRIPTS.filter(
      (file) => STATE_ATTRIBUTE.test(file.text) || /--ro-hl\b/.test(file.text),
    ).map((file) => file.path);
    expect(found).toEqual([]);
  });

  // N6: the grid scrolls 10,000 cards; a blur behind each card costs too much paint. Round 24: the
  // panel of the reminder of today, one per page, is smoked glass with a blur.
  it('draws a backdrop blur only on the panel of the reminder of today', () => {
    const blurred = RULES.filter((rule) => /backdrop-filter\s*:/.test(rule.body))
      .filter((rule) => !rule.selectors.every((selector) => selector.includes('.rn-due-panel')))
      .map((rule) => `${rule.file}: ${rule.selectors.join(', ')}`);
    expect(blurred).toEqual([]);
  });
});

// N5: the fonts of the new look load only where it is on: only its own stylesheets name them.
describe('the fonts of the new look', () => {
  it('are named by the new look stylesheets and their own font faces only', () => {
    const naming = readSourceFiles(['.css'])
      .filter((file) => /Rubik|Space Grotesk/.test(file.text))
      .map((file) => file.path)
      .filter(
        (path) =>
          !path.startsWith('features/new-look/') && path !== 'assets/fonts/new-look-fonts.css',
      );
    expect(naming).toEqual([]);
  });
});
