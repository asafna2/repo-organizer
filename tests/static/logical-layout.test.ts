// T1.06, FR-16, R35: layouts use logical directions only (ms-, me-, ps-, pe-, start-, end-,
// border-s, rounded-e, text-start, margin-inline-start, ...), so Hebrew (RTL) and English (LTR)
// share one layout. This scan fails on physical-direction utilities and CSS properties in src/.
import { describe, expect, it } from 'vitest';
import {
  findMatches,
  isTestFile,
  readSourceFiles,
  type Finding,
  type SourceFile,
} from '../helpers/source-files';

interface Rule {
  readonly what: string;
  readonly pattern: RegExp;
  /** File extensions the rule applies to. */
  readonly in: readonly string[];
  /** Match the whole file, so a pattern can span lines (a style object over several lines). */
  readonly acrossLines?: true;
}

const CLASSES = ['.ts', '.tsx', '.html', '.css'];
const CSS = ['.css'];
const SCRIPT = ['.ts', '.tsx'];

const RULES: readonly Rule[] = [
  {
    what: 'margin, padding, scroll or inset utilities with a physical side (ml-, pr-, left-)',
    pattern:
      /(?<![\w-])-?(?:m[lr]|p[lr]|scroll-m[lr]|scroll-p[lr]|left|right)-(?:\d|px\b|auto\b|full\b|\[|\()/,
    in: CLASSES,
  },
  {
    what: 'border or radius utilities with a physical side (border-l, rounded-tr-)',
    pattern:
      /(?<![\w-])(?:border-[lr]|rounded-[lr]|rounded-[tb][lr])(?:-[\w[(][^\s'"`]*)?(?![\w-])/,
    in: CLASSES,
  },
  {
    what: 'text, float or clear utilities with a physical side (text-left, float-right)',
    pattern: /(?<![\w-])(?:text|float|clear)-(?:left|right)(?![\w-])/,
    in: CLASSES,
  },
  {
    what: 'origin utilities with a physical side (origin-top-left)',
    pattern: /(?<![\w-])origin-(?:top-|bottom-)?(?:left|right)(?![\w-])/,
    in: CLASSES,
  },
  {
    what: 'space-x without its reverse variant (use gap-x on flex or grid)',
    pattern: /(?<![\w-])-?space-x-(?!reverse(?![\w-]))[\w[(]/,
    in: CLASSES,
  },
  {
    what: 'arbitrary properties with a physical side ([margin-left:4px], [left:0])',
    pattern:
      /\[(?:(?:margin|padding|scroll-margin|scroll-padding|border)-(?:left|right)(?:-(?:width|style|color))?|border-(?:top|bottom)-(?:left|right)-radius|left|right):|\[(?:text-align|float|clear):(?:left|right)\]/,
    in: CLASSES,
  },
  {
    what: 'physical CSS properties (margin-left, padding-right, border-left-width)',
    pattern:
      /(?<![\w-])(?:margin|padding|scroll-margin|scroll-padding|border)-(?:left|right)(?:-(?:width|style|color))?\s*:/,
    in: CSS,
  },
  {
    what: 'physical corner radius properties (border-top-left-radius)',
    pattern: /(?<![\w-])border-(?:top|bottom)-(?:left|right)-radius\s*:/,
    in: CSS,
  },
  {
    what: 'the left and right properties (use inset-inline-start and -end)',
    pattern: /(?<![\w-])(?:left|right)\s*:\s*[^\s;{}]/,
    in: CSS,
  },
  {
    what: 'physical text-align, float or clear values',
    pattern: /(?<![\w-])(?:text-align|float|clear)\s*:\s*(?:left|right)\b/,
    in: CSS,
  },
  {
    what: 'physical inline style properties (marginLeft, borderRightWidth)',
    pattern:
      /\b(?:margin|padding|scrollMargin|scrollPadding|border)(?:Left|Right)(?:Width|Style|Color)?\b|\bborder(?:Top|Bottom)(?:Left|Right)Radius\b/,
    in: SCRIPT,
  },
  {
    what: 'physical inline style values (textAlign: "left", float: "right")',
    pattern: /\b(?:textAlign|float|clear)\s*:\s*['"](?:left|right)['"]/,
    in: SCRIPT,
  },
  {
    what: 'left or right in an inline style object',
    pattern: /style=\{\{[^}]*\b(?:left|right)\s*:/,
    in: SCRIPT,
    acrossLines: true,
  },
];

const sources = readSourceFiles(CLASSES).filter((file) => !isTestFile(file.path));

function filesFor(rule: Rule, files: readonly SourceFile[]): readonly SourceFile[] {
  return files.filter((file) => rule.in.some((extension) => file.path.endsWith(extension)));
}

/** Matches over whole files, each reported at the line where it starts. */
function findMatchesAcrossLines(files: readonly SourceFile[], pattern: RegExp): readonly Finding[] {
  const search = new RegExp(pattern.source, `${pattern.flags.replace('g', '')}g`);
  return files.flatMap((file) =>
    Array.from(file.text.matchAll(search), (match) => ({
      path: file.path,
      line: file.text.slice(0, match.index).split('\n').length,
      match: match[0],
    })),
  );
}

function violations(rule: Rule, files: readonly SourceFile[]): readonly Finding[] {
  const scanned = filesFor(rule, files);
  return rule.acrossLines === true
    ? findMatchesAcrossLines(scanned, rule.pattern)
    : findMatches(scanned, rule.pattern);
}

describe('logical layout in src/', () => {
  it('scans the source tree', () => {
    expect(sources.length).toBeGreaterThan(10);
  });

  it.each(RULES.map((rule) => [rule.what, rule] as const))('has no %s', (_what, rule) => {
    expect(violations(rule, sources)).toEqual([]);
  });
});

describe('the logical layout scanner itself', () => {
  function caught(text: string, extension: string): boolean {
    const file = { path: `sample${extension}`, text };
    return RULES.some((rule) => violations(rule, [file]).length > 0);
  }

  it.each([
    '[margin-left:4px]',
    'hover:[padding-right:2px]',
    '[border-left:1px_solid]',
    '[border-right-width:2px]',
    '[border-top-left-radius:2px]',
    '[left:0]',
    '[text-align:left]',
    '[float:right]',
  ])('catches the arbitrary property %j', (text) => {
    expect(caught(`<div className="${text}" />`, '.tsx')).toBe(true);
  });

  it.each([
    '[text-align:match-parent]',
    '[overflow-wrap:anywhere]',
    '[margin-inline-start:4px]',
    '[inset-inline-end:0]',
  ])('leaves the arbitrary property %j alone', (text) => {
    expect(caught(`<div className="${text}" />`, '.tsx')).toBe(false);
  });

  it('catches left or right in a style object over several lines, at the right line', () => {
    const file = {
      path: 'sample.tsx',
      text: 'const a = 1;\n<div\n  style={{\n    left: 0,\n  }}\n/>',
    };
    const rule = RULES.find((candidate) => candidate.acrossLines === true);

    expect(rule === undefined ? [] : violations(rule, [file])).toEqual([
      { path: 'sample.tsx', line: 3, match: 'style={{\n    left:' },
    ]);
  });

  it.each([
    'ml-2',
    'hover:mr-auto',
    '-left-4',
    'pl-[3px]',
    'pr-(--gap)',
    'right-0',
    'border-l',
    'border-r-2',
    'border-l-frame',
    'rounded-tl-sticker',
    'rounded-r',
    'text-right',
    'md:text-left',
    'float-left',
    'origin-top-left',
    'space-x-4',
  ])('catches the utility %j', (text) => {
    expect(caught(`<div className="${text}" />`, '.tsx')).toBe(true);
  });

  it.each([
    'margin-left: 4px;',
    'padding-right:0;',
    'border-left-width: 1px;',
    'border-top-right-radius: 2px;',
    'left: 0;',
    'text-align: right;',
    'float: left;',
  ])('catches the CSS declaration %j', (text) => {
    expect(caught(`.box { ${text} }`, '.css')).toBe(true);
  });

  it.each([
    'style={{ marginLeft: 4 }}',
    "style={{ textAlign: 'right' }}",
    'style={{ left: 0 }}',
    'borderTopLeftRadius',
  ])('catches the inline style %j', (text) => {
    expect(caught(text, '.tsx')).toBe(true);
  });

  it.each([
    'ms-2 me-auto ps-4 pe-2',
    'start-0 end-0',
    'border-s border-e-2 border-line',
    'rounded-s rounded-sticker',
    'text-start text-end',
    'space-x-reverse gap-x-2',
    '// reads left-to-right, the left side',
    'const pair = { left: 1, right: 2 };',
    'style={{ marginInlineStart: 4 }}',
  ])('leaves %j alone', (text) => {
    expect(caught(text, '.tsx')).toBe(false);
  });

  it.each(['margin-inline-start: 4px;', 'padding-inline-end: 0;', 'inset-inline-start: 0;'])(
    'leaves the CSS declaration %j alone',
    (text) => {
      expect(caught(`.box { ${text} }`, '.css')).toBe(false);
    },
  );
});
