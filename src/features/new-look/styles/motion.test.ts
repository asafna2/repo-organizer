// D64 (review Q): under reduced motion nothing of the new look slides, rises or fades. Each
// selector of its stylesheets that sets a transition is set to none again in a reduced-motion
// block, by the same selector (a shorter one weighs less and loses to it), and an entry
// animation (@starting-style) applies only when no reduced motion is asked for.
import { describe, expect, it } from 'vitest';
import {
  blocksIn,
  newLookBlocks,
  selectorsOf,
  styleRules,
  type CssBlock,
} from '../../../../tests/support/css-blocks';

const TOP = newLookBlocks();
const REDUCE = /^@media\s*\(prefers-reduced-motion:\s*reduce\)$/u;
const NO_PREFERENCE = /^@media\s*\(prefers-reduced-motion:\s*no-preference\)$/u;
const OTHER_MEDIA = /^@media\b(?!\s*\(prefers-reduced-motion:\s*reduce\))/u;
const MOVES = /(?:^|;)\s*transition\s*:\s*(?!none\s*;)/u;
/** The style rules that may move: at the top, and in every media block but the reduced one. */
const RULES = styleRules([...TOP, ...blocksIn(TOP, OTHER_MEDIA)]);
const isEntry = (block: CssBlock): boolean => block.prelude.startsWith('@starting-style');

describe('the new look under reduced motion (review Q)', () => {
  it('finds the transitions, so the checks below are not empty', () => {
    expect(RULES.filter((rule) => MOVES.test(rule.body)).length).toBeGreaterThan(3);
  });

  it('sets every transition to none by its own selector', () => {
    const stilled = blocksIn(TOP, REDUCE)
      .filter((rule) => /transition\s*:\s*none\s*;/u.test(rule.body))
      .flatMap((rule) => selectorsOf(rule.prelude));
    const missing = RULES.filter((rule) => MOVES.test(rule.body))
      .flatMap((rule) => selectorsOf(rule.prelude).map((selector) => ({ rule, selector })))
      .filter(({ selector }) => !stilled.includes(selector))
      .map(({ rule, selector }) => `${rule.file}: ${selector}`);
    expect(missing).toEqual([]);
  });

  it('runs an entry animation only when no reduced motion is asked for', () => {
    expect(TOP.filter(isEntry)).toEqual([]);
    expect(blocksIn(TOP, NO_PREFERENCE).filter(isEntry)).not.toEqual([]);
  });
});
