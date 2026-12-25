// The geometry of the virtual card grid (D52) and keyboard movement between its items. Cards have
// a fixed height, so a row of cards is one virtual row and the windowing stays simple (NFR-04).
// The column count follows the width of the list, like the design's
// `repeat(auto-fill, minmax(min(300px, 100%), 1fr))` with an 18 pixel gap.
import { defaultRangeExtractor, type Range } from '@tanstack/react-virtual';

/** The fixed height of an index card (IndexCard), in pixels. */
export const CARD_HEIGHT = 292;
export const CARD_GAP = 18;
export const CARD_MIN_WIDTH = 300;
/** The height of a compact row, its bottom line included. */
export const ROW_HEIGHT = 52;

export interface NavContext {
  readonly count: number;
  /** 1 in the compact list. */
  readonly columns: number;
  /** In right-to-left layouts the next card is to the left. */
  readonly rtl: boolean;
  /** How many rows PageUp and PageDown move. */
  readonly pageRows: number;
  /** D64 (S5): the first item takes two cells (with two columns or more). */
  readonly wide?: boolean;
}

/**
 * D64 (S5): the cells of a card grid, `columns` to a row. With `wide` the first item fills cells
 * 0 and 1 (the reminder of today at double width) and item i >= 1 sits in cell i + 1; else item i
 * sits in cell i.
 */
export interface GridCells {
  readonly columns: number;
  readonly wide: boolean;
}

export function gridCells(columns: number, wideFirst: boolean): GridCells {
  return { columns, wide: wideFirst && columns >= 2 };
}

export function cellOf(index: number, cells: GridCells): number {
  return cells.wide && index > 0 ? index + 1 : index;
}

/** The item in a cell: the wide first item covers cells 0 and 1. */
export function itemAt(cell: number, cells: GridCells): number {
  return cells.wide ? Math.max(0, cell - 1) : cell;
}

export function rowOf(index: number, cells: GridCells): number {
  return Math.floor(cellOf(index, cells) / cells.columns);
}

export function rowCount(count: number, cells: GridCells): number {
  return count === 0 ? 0 : rowOf(count - 1, cells) + 1;
}

/** The items of a row, from the first to just past the last. */
export function rowItems(row: number, count: number, cells: GridCells): readonly [number, number] {
  const first = row === 0 ? 0 : itemAt(row * cells.columns, cells);
  return [first, Math.min(count, itemAt((row + 1) * cells.columns, cells))];
}

/** D64: the size of a card of the grid and the gap between cards; the index cards by default. */
export interface CardLayout {
  readonly height: number;
  readonly gap: number;
  readonly minWidth: number;
  /** The room kept at the window's foot, under the page's fade: a row the keys reach stays above it. */
  readonly scrollEnd?: number;
}

export const INDEX_CARD_LAYOUT: CardLayout = {
  height: CARD_HEIGHT,
  gap: CARD_GAP,
  minWidth: CARD_MIN_WIDTH,
};

export function columnsFor(width: number, layout: CardLayout = INDEX_CARD_LAYOUT): number {
  return Math.max(1, Math.floor((width + layout.gap) / (layout.minWidth + layout.gap)));
}

export function cardWidth(width: number, columns: number, gap = CARD_GAP): number {
  return Math.max(0, (width - gap * (columns - 1)) / columns);
}

function step(key: string, context: NavContext): number | null {
  const { columns, rtl, pageRows } = context;
  const across = columns > 1 ? 1 : null;
  const forward = rtl ? 'ArrowLeft' : 'ArrowRight';
  const backward = rtl ? 'ArrowRight' : 'ArrowLeft';
  const steps: Readonly<Record<string, number | null>> = {
    ArrowDown: columns,
    ArrowUp: -columns,
    [forward]: across,
    [backward]: across === null ? null : -across,
    PageDown: pageRows * columns,
    PageUp: -pageRows * columns,
  };
  return Object.hasOwn(steps, key) ? (steps[key] ?? null) : null;
}

/**
 * The virtual rows to render: the visible range with its buffer, plus `keep` (the row that holds
 * the focus), so a focused item never leaves the DOM. Sorted, each index once.
 */
export function keepInRange(range: Range, keep: number | null): number[] {
  const indexes = defaultRangeExtractor(range);
  return keep === null || keep >= range.count || indexes.includes(keep)
    ? indexes
    : [...indexes, keep].toSorted((a, b) => a - b);
}

/** The item a key moves the focus to, or null when the key does not move it. */
export function nextFocusIndex(key: string, index: number, context: NavContext): number | null {
  const last = context.count - 1;
  if (last < 0) {
    return null;
  }
  if (key === 'Home' || key === 'End') {
    return key === 'Home' ? 0 : last;
  }
  const delta = step(key, context);
  if (delta === null) {
    return null;
  }
  const cells = gridCells(context.columns, context.wide === true);
  // A step forward from the wide first item starts from its second cell.
  const from = cells.wide && index === 0 && delta === 1 ? 1 : cellOf(index, cells);
  return itemAt(Math.min(cellOf(last, cells), Math.max(0, from + delta)), cells);
}
