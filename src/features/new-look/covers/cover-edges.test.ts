// D64 (N6): the edges keep one decimal exactly as the design writes them (toFixed(1)), with a
// faster path for the thousands of numbers a grid of covers writes.
import { describe, expect, it } from 'vitest';
import { seededRandom } from './cover-color';
import { COVER_CUTS, CUT_LAYERS, edgeOf, fixed } from './cover-edges';

describe('fixed', () => {
  it.each([
    0, -0, 0.04, -0.04, 0.05, -0.05, 0.15, 0.25, 0.35, 1.05, 1.25, 1.45, 2.675, -1.25, -1.45, 12,
    -12, 332, 99.95, -99.95, 1234.56, 0.95, 9.95, -9.95, 1e-7, -1e-7,
  ])('writes %d as toFixed(1) does', (value) => {
    expect(fixed(value)).toBe(value.toFixed(1));
  });

  it('agrees with toFixed(1) on 200,000 numbers a cover could write', () => {
    const random = seededRandom(7);
    const values = Array.from({ length: 200_000 }, (_, index) => {
      const value = (random() - 0.5) * (index % 2 === 0 ? 2400 : 24);
      return index % 3 === 0 ? Math.round(value * 100) / 100 : value;
    });
    expect(values.filter((value) => fixed(value) !== value.toFixed(1))).toEqual([]);
  });
});

describe('edgeOf', () => {
  it.each(COVER_CUTS)('draws the %s edge across the whole width', (cut) => {
    const edge = edgeOf({
      cut,
      random: seededRandom(3),
      width: 320,
      y: 80,
      amplitude: 18,
      turns: 1.1,
      phase: 0.4,
      tilt: 18,
    });
    const numbers = (edge.match(/-?\d+\.\d/g) ?? []).map(Number);

    expect(edge.startsWith('M')).toBe(true);
    expect(numbers.length).toBeGreaterThanOrEqual(4);
    // A peak may lean a little inward; the paper under the edge still runs past both sides.
    expect(numbers[0]).toBeLessThan(10);
    expect(numbers.at(-2)).toBeGreaterThan(310);
    expect(CUT_LAYERS[cut]).toBeGreaterThanOrEqual(4);
  });

  it('draws a fold as one straight line at its tilt', () => {
    const edge = edgeOf({
      cut: 'folds',
      random: () => 0.5,
      width: 300,
      y: 50,
      amplitude: 0,
      turns: 1,
      phase: 0,
      tilt: 45,
    });
    expect(edge).toBe('M-12.0 -112.0 L312.0 212.0');
  });
});
