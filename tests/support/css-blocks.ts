// The new look's stylesheets read as blocks, for the tests that check its CSS (reviews E, Q and T):
// each block at one level, with what comes before its brace (a selector list or an at-rule) and
// its body. Comments are removed first; strings holding braces are not expected in these files.
import { readdirSync, readFileSync } from 'node:fs';

export interface CssBlock {
  /** The stylesheet's file name, e.g. card.css. */
  readonly file: string;
  /** What comes before the brace: a selector list, or an at-rule with its query. */
  readonly prelude: string;
  readonly body: string;
}

const STYLES = new URL('../../src/features/new-look/styles/', import.meta.url);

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

/** The blocks of `text` at its own level. */
export function blocksOf(file: string, text: string): readonly CssBlock[] {
  const open = text.indexOf('{');
  if (open === -1) {
    return [];
  }
  const end = blockEnd(text, open);
  const prelude = (text.slice(0, open).split(';').at(-1) ?? '').trim();
  return [
    { file, prelude, body: text.slice(open + 1, end - 1) },
    ...blocksOf(file, text.slice(end)),
  ];
}

/** The selectors of a prelude, each on one line. */
export function selectorsOf(prelude: string): readonly string[] {
  return prelude.split(',').map((selector) => selector.trim().replace(/\s+/gu, ' '));
}

/** The blocks at the top of every stylesheet of the new look. */
export function newLookBlocks(): readonly CssBlock[] {
  return readdirSync(STYLES)
    .filter((file) => file.endsWith('.css'))
    .flatMap((file) => {
      const text = readFileSync(new URL(file, STYLES), 'utf8').replace(/\/\*[\s\S]*?\*\//gu, '');
      return blocksOf(file, text);
    });
}

/** The blocks inside the at-rules of `blocks` whose prelude matches `query`. */
export function blocksIn(blocks: readonly CssBlock[], query: RegExp): readonly CssBlock[] {
  return blocks
    .filter((block) => query.test(block.prelude))
    .flatMap((block) => blocksOf(block.file, block.body));
}

/** The style rules of `blocks` (no at-rules). */
export function styleRules(blocks: readonly CssBlock[]): readonly CssBlock[] {
  return blocks.filter((block) => !block.prelude.startsWith('@'));
}

/** The rule of `file` whose selector list holds `selector`; throws when there is none. */
export function ruleFor(blocks: readonly CssBlock[], file: string, selector: string): CssBlock {
  const rule = blocks.find(
    (block) => block.file === file && selectorsOf(block.prelude).includes(selector),
  );
  if (rule === undefined) {
    throw new Error(`No rule for ${selector} in ${file}.`);
  }
  return rule;
}
