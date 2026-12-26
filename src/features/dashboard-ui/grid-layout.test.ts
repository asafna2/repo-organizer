import { describe, expect, it } from 'vitest';
import {
  CARD_GAP,
  CARD_HEIGHT,
  CARD_MIN_WIDTH,
  cardWidth,
  cellOf,
  columnsFor,
  itemAt,
  nextFocusIndex,
  rowCount,
  rowItems,
  rowOf,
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

describe('the cells of the card grid (D64, S5)', () => {
  const plain = { columns: 3, wide: false };
  const wide = { columns: 3, wide: true };

  it('puts item i in cell i, or in cell i + 1 after a wide first item', () => {
    expect([0, 1, 2, 3].map((index) => cellOf(index, plain))).toEqual([0, 1, 2, 3]);
    expect([0, 1, 2, 3].map((index) => cellOf(index, wide))).toEqual([0, 2, 3, 4]);
    expect([0, 1, 2, 3].map((cell) => itemAt(cell, wide))).toEqual([0, 0, 1, 2]);
    expect([0, 1, 2, 3].map((cell) => itemAt(cell, plain))).toEqual([0, 1, 2, 3]);
  });

  it('counts the rows and the items of each row', () => {
    expect([0, 1, 2, 5].map((index) => rowOf(index, wide))).toEqual([0, 0, 1, 2]);
    expect([0, 1, 2, 3, 4, 7].map((count) => rowCount(count, wide))).toEqual([0, 1, 1, 2, 2, 3]);
    expect([0, 3, 4].map((count) => rowCount(count, plain))).toEqual([0, 1, 2]);
    expect(rowItems(0, 10, wide)).toEqual([0, 2]);
    expect(rowItems(1, 10, wide)).toEqual([2, 5]);
    expect(rowItems(3, 10, wide)).toEqual([8, 10]);
    expect(rowItems(1, 10, plain)).toEqual([3, 6]);
    expect(rowItems(0, 1, wide)).toEqual([0, 1]);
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

  // D64 (S5): the reminder of today takes the first two cells of the first row.
  describe('with a wide first item', () => {
    const wide = { ...grid, wide: true };

    it('steps across the wide item in one press, both ways', () => {
      expect(nextFocusIndex('ArrowRight', 0, wide)).toBe(1);
      expect(nextFocusIndex('ArrowLeft', 1, wide)).toBe(0);
      expect(nextFocusIndex('ArrowLeft', 0, wide)).toBe(0);
      expect(nextFocusIndex('ArrowLeft', 0, { ...wide, rtl: true })).toBe(1);
    });

    it('moves by the cells of a row with up and down', () => {
      // Row 0: item 0 (cells 0 and 1), item 1. Row 1: items 2, 3, 4. Row 2: items 5, 6, 7.
      expect(nextFocusIndex('ArrowDown', 0, wide)).toBe(2);
      expect(nextFocusIndex('ArrowDown', 1, wide)).toBe(4);
      expect(nextFocusIndex('ArrowUp', 3, wide)).toBe(0);
      expect(nextFocusIndex('ArrowUp', 4, wide)).toBe(1);
      expect(nextFocusIndex('ArrowDown', 4, wide)).toBe(7);
      expect(nextFocusIndex('ArrowDown', 8, wide)).toBe(9);
      expect(nextFocusIndex('PageDown', 0, wide)).toBe(5);
    });

    it('is the plain grid with one column', () => {
      const list = { ...wide, columns: 1, pageRows: 5 };
      expect(nextFocusIndex('ArrowDown', 0, list)).toBe(1);
      expect(nextFocusIndex('ArrowUp', 1, list)).toBe(0);
    });
  });

  it('ignores left and right in the one-column list, other keys and an empty list', () => {
    const list = { count: 10, columns: 1, rtl: false, pageRows: 5 };

    expect(nextFocusIndex('ArrowRight', 2, list)).toBeNull();
    expect(nextFocusIndex('ArrowDown', 2, list)).toBe(3);
    expect(nextFocusIndex('Enter', 2, grid)).toBeNull();
    expect(nextFocusIndex('ArrowDown', 0, { ...grid, count: 0 })).toBeNull();
  });
});
