// D64 (S5, rounds 24 and 25): the reminder's panel of smoked glass keeps its words readable with
// no help from the blur (N8). Each colour is read from due.css and laid over the panel's fill,
// itself over the lightest colour the due cover can show under the panel: its spark, under more
// light than a cover ever gets at its foot. The wash over the cover only darkens it further.
// The owner and the name sit on the cover itself: the owner in the sky (the layers start lower),
// the name over the layers, both under the title's band of wash.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { composite, contrastRatio } from '@/shared/ui/theme/contrast';
import { COVER_PALETTES, mixColor } from '../covers/cover-color';

const css = readFileSync(new URL('./due.css', import.meta.url), 'utf8');
const AA = 4.5;
const NON_TEXT = 3;
const LARGE = 3;
const CLEAR = 'rgba(0, 0, 0, 0)';

/** The value of `property` in the rule that starts with `selector`. */
function declared(selector: string, property: string): string {
  const start = css.indexOf(`\n${selector} {`);
  if (start < 0) {
    throw new Error(`No rule for ${selector}.`);
  }
  const body = css.slice(start, css.indexOf('}', start));
  const value = new RegExp(`\\n\\s*${property}:\\s*([^;]+);`, 'u').exec(body)?.[1];
  if (value === undefined) {
    throw new Error(`No ${property} in ${selector}.`);
  }
  return value.trim();
}

const LIT_SPARK = composite('rgba(255, 255, 255, 0.1)', COVER_PALETTES.due.spark);
const PANEL = composite(declared('.rn-due-panel', 'background'), LIT_SPARK);

/** The firmest colour of a gradient's stops. */
function firmest(value: string): string {
  const alpha = (color: string) => Number(color.slice(color.lastIndexOf(',') + 1, -1));
  const colors = value.match(/rgba\([^)]+\)/gu) ?? [];
  return colors.reduce((best, color) => (alpha(color) > alpha(best) ? color : best), CLEAR);
}

/** The start side's wash at `share` of the card's width: its first gradient fades to nothing. */
function startWashAt(share: number): string {
  const value = declared("html[dir='rtl'] .rn-due-cover::after", 'background');
  const stops = /rgba\(4, 6, 10, ([\d.]+)\), rgba\(4, 6, 10, 0\) (\d+)%/u.exec(value);
  if (stops?.[1] === undefined || stops[2] === undefined) {
    throw new Error('No wash at the start side.');
  }
  const alpha = Number(stops[1]) * Math.max(0, 1 - share / (Number(stops[2]) / 100));
  return `rgba(4, 6, 10, ${alpha.toFixed(3)})`;
}

/** A colour on a fill laid over the panel; a translucent colour is laid over the fill too. */
function ratioOn(color: string, fill: string = CLEAR): number {
  const ground = composite(fill, PANEL);
  return contrastRatio(composite(color, ground), ground);
}

describe('the reminder of today', () => {
  it('keeps its reason, its facts and its language at 4.5:1 on the panel', () => {
    expect(ratioOn(declared('.rn-due-why', 'color'))).toBeGreaterThanOrEqual(AA);
    expect(ratioOn(declared('.rn-due-meta', 'color'))).toBeGreaterThanOrEqual(AA);
    expect(ratioOn(declared('.rn-due-meta .rn-lang', 'color'))).toBeGreaterThanOrEqual(AA);
  });

  it('keeps the words of its follow-up and of its buttons at 4.5:1 on their fills', () => {
    const white = declared('.rn-due', 'color');
    expect(ratioOn(white, declared('.rn-due-pill', 'background'))).toBeGreaterThanOrEqual(AA);
    const glass = declared('.rn-due .rn-due-glass', 'background');
    expect(ratioOn(declared('.rn-due .rn-due-glass', 'color'), glass)).toBeGreaterThanOrEqual(AA);
    const hover = declared('.rn-due .rn-due-glass:hover', 'background');
    expect(ratioOn(white, hover)).toBeGreaterThanOrEqual(AA);
    const open = declared('.rn-due .rn-due-open', 'background');
    expect(ratioOn(declared('.rn-due .rn-due-open', 'color'), open)).toBeGreaterThanOrEqual(AA);
    // Round 25: with the details open, "Open on GitHub" turns to glass.
    const beside = '.rn-app-sheet .rn-due .rn-due-open';
    expect(
      ratioOn(declared(beside, 'color'), declared(beside, 'background')),
    ).toBeGreaterThanOrEqual(AA);
  });

  it('keeps its owner at 4.5:1 and its name at 3:1 on the cover, under the wash and the band', () => {
    const white = declared('.rn-due-owner', 'color');
    const band = firmest(declared('.rn-due-title', 'background'));
    // The owner's line reaching 30% of the card's width, over the sky's lightest colour.
    const sky = composite(band, composite(startWashAt(0.3), COVER_PALETTES.due.skyBottom));
    expect(contrastRatio(white, sky)).toBeGreaterThanOrEqual(AA);
    // A long name crosses the card: the band alone, over the lightest layer.
    const layer = mixColor(COVER_PALETTES.due.spark, COVER_PALETTES.due.light, 0.2);
    expect(contrastRatio(white, composite(band, layer))).toBeGreaterThanOrEqual(LARGE);
  });

  it("draws a late follow-up's mark and the focus ring at 3:1 or more", () => {
    const pill = declared('.rn-due-pill', 'background');
    expect(ratioOn(declared('.rn-due-late .rn-ic', 'color'), pill)).toBeGreaterThanOrEqual(
      NON_TEXT,
    );
    const ring = /#[0-9a-f]{6}/u.exec(declared('.rn-due-late', 'box-shadow'))?.[0] ?? '';
    expect(ratioOn(ring, pill)).toBeGreaterThanOrEqual(NON_TEXT);
    expect(
      ratioOn(declared('.rn-page .rn-due :focus-visible', 'outline-color')),
    ).toBeGreaterThanOrEqual(NON_TEXT);
  });
});
