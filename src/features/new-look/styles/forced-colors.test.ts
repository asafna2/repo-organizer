// D64 (review T): forced colours drop the fills and the shadows that draw the new look's controls
// and their states. Under them each control drawn by its fill takes a border of a system colour,
// each pressed or checked state drawn by a fill takes the system's highlight by the same selector,
// and the open card's ring is the highlight too. The stylesheet that does it is part of the page.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  blocksIn,
  newLookBlocks,
  selectorsOf,
  styleRules,
} from '../../../../tests/support/css-blocks';

const TOP = newLookBlocks();
const FORCED = blocksIn(TOP, /^@media\s*\(forced-colors:\s*active\)$/u);
const SYSTEM = '(?:ButtonText|CanvasText|Highlight)';

/** The forced-colours rule for `selector`, or an empty body. */
function forcedBody(selector: string): string {
  return FORCED.filter((rule) => selectorsOf(rule.prelude).includes(selector))
    .map((rule) => rule.body)
    .join(';');
}

describe('the new look under forced colours (review T)', () => {
  it.each([
    '.rn-ib',
    '.rn-chip',
    '.rn-button',
    '.rn-seg-button',
    '.rn-nav',
    '.rn-head-button',
    '.rn-menu-seg button',
    '.rn-kpi-go',
    '.rn-search',
  ])('draws the edge of %s', (selector) => {
    expect(forcedBody(selector)).toMatch(new RegExp(`border:\\s*1px solid ${SYSTEM};`, 'u'));
  });

  it('marks each pressed or checked state drawn by a fill with the highlight', () => {
    const states = styleRules(TOP)
      .filter((rule) => /\[aria-(?:pressed|checked)='true'\]/u.test(rule.prelude))
      .filter((rule) => /(?:^|;)\s*background\s*:/u.test(rule.body))
      .flatMap((rule) => selectorsOf(rule.prelude));
    expect(states.length).toBeGreaterThan(5);
    const unmarked = states.filter(
      (selector) =>
        !/background:\s*Highlight;/u.test(forcedBody(selector)) ||
        !/color:\s*HighlightText;/u.test(forcedBody(selector)),
    );
    expect(unmarked).toEqual([]);
  });

  it('rings the open card with the highlight', () => {
    expect(forcedBody('.rn-card-current')).toMatch(/outline-color:\s*Highlight;/u);
  });

  it('is part of the page', () => {
    const app = readFileSync(new URL('../../../shared/ui/app.css', import.meta.url), 'utf8');
    expect(app).toMatch(/@import '\.\.\/\.\.\/features\/new-look\/styles\/forced-colors\.css'/u);
  });
});
