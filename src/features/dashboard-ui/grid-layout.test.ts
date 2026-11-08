import { describe, expect, it } from 'vitest';
import {
  CARD_GAP,
  CARD_HEIGHT,
  CARD_MIN_WIDTH,
  cardWidth,
  columnsFor,
  nextFocusIndex,
} from './grid-layout';

describe('the card grid geometry (D52)', () => {
  it('keeps the index card size of the Catalog style', () => {
    expect(CARD_HEIGHT).toBe(292);
    expect(CARD_GAP).toBe(18);
    expect(CARD_MIN_WIDTH).toBe(300);
  });

  it.each([
    [0, 1],
    [299, 1],
    [617, 1],
    [618, 2],
    [954, 3],
    [1272, 4],
  ])('fits %d pixels into %d columns of at least 300 pixels', (width, columns) => {
    expect(columnsFor(width)).toBe(columns);
  });

  it('splits the width between the columns, minus the gaps', () => {
    expect(cardWidth(954, 3)).toBe(306);
    expect(cardWidth(250, 1)).toBe(250);
    expect(cardWidth(0, 1)).toBe(0);
  });
});

describe('nextFocusIndex', () => {
  const grid = { count: 10, columns: 3, rtl: false, pageRows: 2 };

  it('moves by one column with the arrows across a row, and mirrors them right to left', () => {
    expect(nextFocusIndex('ArrowRight', 4, grid)).toBe(5);
    expect(nextFocusIndex('ArrowLeft', 4, grid)).toBe(3);
    expect(nextFocusIndex('ArrowRight', 4, { ...grid, rtl: true })).toBe(3);
    expect(nextFocusIndex('ArrowLeft', 4, { ...grid, rtl: true })).toBe(5);
  });

  it('moves by a row with up and down, and by pages', () => {
    expect(nextFocusIndex('ArrowDown', 4, grid)).toBe(7);
    expect(nextFocusIndex('ArrowUp', 4, grid)).toBe(1);
    expect(nextFocusIndex('PageDown', 0, grid)).toBe(6);
    expect(nextFocusIndex('PageUp', 9, grid)).toBe(3);
  });

  it('goes to the first and the last item', () => {
    expect(nextFocusIndex('Home', 5, grid)).toBe(0);
    expect(nextFocusIndex('End', 5, grid)).toBe(9);
  });

  it('stops at the edges', () => {
    expect(nextFocusIndex('ArrowDown', 8, grid)).toBe(9);
    expect(nextFocusIndex('ArrowUp', 1, grid)).toBe(0);
    expect(nextFocusIndex('ArrowLeft', 0, grid)).toBe(0);
  });

  it('ignores left and right in the one-column list, other keys and an empty list', () => {
    const list = { count: 10, columns: 1, rtl: false, pageRows: 5 };

    expect(nextFocusIndex('ArrowRight', 2, list)).toBeNull();
    expect(nextFocusIndex('ArrowDown', 2, list)).toBe(3);
    expect(nextFocusIndex('Enter', 2, grid)).toBeNull();
    expect(nextFocusIndex('ArrowDown', 0, { ...grid, count: 0 })).toBeNull();
  });
});
