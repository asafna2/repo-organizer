// D64 (reviews X and Y): the grid lays each card's button under the card, so the card lets a
// press through to it, but on the select box and the reminder's panel; nothing takes the presses
// off the select box. The focus ring is the item's, drawn over the card where the card's shadow
// and ink ring never cover it, and outside the ink ring of an open or selected card, so both show.
// Review AD: a head tile wraps its parts rather than overflow. The E2E presses and measures them.
import { describe, expect, it } from 'vitest';
import {
  blocksIn,
  newLookBlocks,
  ruleFor,
  selectorsOf,
  styleRules,
} from '../../../../tests/support/css-blocks';

const blocks = newLookBlocks();

function declared(file: string, selector: string, property: string): string | undefined {
  const { body } = ruleFor(blocks, file, selector);
  return new RegExp(`(?:^|;|\\s)${property}:\\s*([^;]+);`, 'u').exec(body)?.[1]?.trim();
}

describe('a card of the grid over its button (reviews X and Y)', () => {
  it('lets a press through to the button, but on the select box and the reminder panel', () => {
    expect(declared('card.css', '.rn-grid li > .rn-card', 'pointer-events')).toBe('none');
    expect(declared('card.css', ".rn-grid li > .rn-card [role='checkbox']", 'pointer-events')).toBe(
      'auto',
    );
    expect(declared('due.css', '.rn-grid li > .rn-due .rn-due-panel', 'pointer-events')).toBe(
      'auto',
    );
    // Round 1 took them off the whole reminder, its select box with it.
    const off = styleRules(blocks).filter(
      (rule) =>
        /pointer-events:\s*none/u.test(rule.body) &&
        selectorsOf(rule.prelude).some((selector) => /rn-due$|checkbox|chips/u.test(selector)),
    );
    expect(off).toEqual([]);
  });

  it('draws the focus ring over the card, out of the ink ring of an open or selected card', () => {
    const ring = '.rn-grid li:has(> button:focus-visible)::before';
    expect(declared('card.css', '.rn-grid li > button:focus-visible', 'outline')).toBe('none');
    expect(declared('card.css', ring, 'z-index')).toBe('1');
    expect(declared('card.css', ring, 'pointer-events')).toBe('none');
    expect(declared('card.css', ring, 'border')).toBe('2px solid var(--rn-focus)');
    // Alone, the ring is where the outline was: 3px to 5px out of the card.
    expect(declared('card.css', ring, 'inset')).toBe('-5px');
    // The ink ring takes 3px to 5px out; beside it the focus ring takes 7px to 9px.
    expect(declared('card.css', '.rn-card-current', 'outline')).toBe('2px solid var(--rn-ink)');
    expect(declared('card.css', '.rn-card-current', 'outline-offset')).toBe('3px');
    for (const state of ['current', 'selected']) {
      const beside = `.rn-grid li:has(> button:focus-visible):has(> .rn-card-${state})::before`;
      expect(declared('card.css', beside, 'inset')).toBe('-9px');
    }
  });
});

describe('a tile of the head (review AD)', () => {
  it('wraps its number, its drawing or button and its label rather than overflow', () => {
    expect(declared('page.css', '.rn-kpi', 'display')).toBe('flex');
    expect(declared('page.css', '.rn-kpi', 'flex-wrap')).toBe('wrap');
    expect(declared('page.css', '.rn-kpi-label', 'flex')).toBe('1 1 100%');
    expect(declared('page.css', '.rn-kpi-label', 'flex-wrap')).toBe('wrap');
    // The label wraps in the tile's width, and never widens the tile past its number and button.
    expect(declared('page.css', '.rn-kpi-label', 'contain')).toBe('inline-size');
    // Under 1100px a tile wider than the line shrinks to it.
    const narrow = blocksIn(blocks, /max-width:\s*1099\.98px/u);
    const tile = ruleFor(narrow, 'page.css', '.rn-kpis > .rn-kpi').body;
    expect(tile).toMatch(/flex:\s*1 1 auto;/u);
    expect(tile).toMatch(/min-inline-size:\s*min\(180px, 100%\);/u);
  });
});
