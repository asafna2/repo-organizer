import { describe, expect, it } from 'vitest';
import {
  EMPTY_SELECTION,
  clearSelection,
  isSelected,
  keepVisible,
  selectAll,
  selectRange,
  selectedInOrder,
  toggleSelection,
  type Selection,
} from './selection';

// T6.03: the selection of the bulk bar. Every function returns a new selection and leaves its
// input as it was: the dashboard keeps the selection in React state.

const LIST: readonly number[] = Object.freeze([10, 20, 30, 40, 50, 60]);

function idsOf(selection: Selection): readonly number[] {
  return [...selection.ids].toSorted((a, b) => a - b);
}

function snapshot(selection: Selection): string {
  return JSON.stringify({ ids: idsOf(selection), anchor: selection.anchor });
}

describe('toggleSelection', () => {
  it('adds an id that is not selected and makes it the anchor', () => {
    const next = toggleSelection(EMPTY_SELECTION, 30);

    expect(idsOf(next)).toEqual([30]);
    expect(next.anchor).toBe(30);
    expect(isSelected(next, 30)).toBe(true);
    expect(isSelected(next, 40)).toBe(false);
  });

  it('removes an id that is selected and keeps it as the anchor', () => {
    const next = toggleSelection(toggleSelection(EMPTY_SELECTION, 30), 30);

    expect(idsOf(next)).toEqual([]);
    expect(next.anchor).toBe(30);
  });

  it('never changes the selection it was given', () => {
    const before = toggleSelection(EMPTY_SELECTION, 10);
    const frozen = snapshot(before);

    const after = toggleSelection(before, 20);

    expect(snapshot(before)).toBe(frozen);
    expect(after).not.toBe(before);
    expect(after.ids).not.toBe(before.ids);
    expect(idsOf(EMPTY_SELECTION)).toEqual([]);
  });
});

describe('selectRange (shift)', () => {
  it('selects every id from the anchor to the clicked one, in list order', () => {
    const start = toggleSelection(EMPTY_SELECTION, 20);

    const next = selectRange(start, LIST, 50);

    expect(idsOf(next)).toEqual([20, 30, 40, 50]);
    expect(next.anchor).toBe(50);
  });

  it('works upwards as well as downwards', () => {
    const start = toggleSelection(EMPTY_SELECTION, 50);

    expect(idsOf(selectRange(start, LIST, 20))).toEqual([20, 30, 40, 50]);
  });

  it('keeps ids selected outside the range', () => {
    const start = toggleSelection(toggleSelection(EMPTY_SELECTION, 60), 20);

    expect(idsOf(selectRange(start, LIST, 30))).toEqual([20, 30, 60]);
  });

  it('clears the range when the clicked id was selected (the range follows the click)', () => {
    const all = selectAll(EMPTY_SELECTION, LIST);
    const anchored = { ...all, anchor: 20 };

    expect(idsOf(selectRange(anchored, LIST, 40))).toEqual([10, 50, 60]);
  });

  it('acts as a toggle without an anchor, or when the anchor left the list', () => {
    expect(idsOf(selectRange(EMPTY_SELECTION, LIST, 40))).toEqual([40]);
    const stale = toggleSelection(EMPTY_SELECTION, 99);

    expect(idsOf(selectRange(stale, LIST, 40))).toEqual([40, 99]);
  });

  it('ignores a clicked id that is not in the list', () => {
    const start = toggleSelection(EMPTY_SELECTION, 20);

    expect(selectRange(start, LIST, 99)).toBe(start);
  });

  it('never changes the selection or the list it was given', () => {
    const start = toggleSelection(EMPTY_SELECTION, 20);
    const frozen = snapshot(start);

    selectRange(start, LIST, 60);

    expect(snapshot(start)).toBe(frozen);
    expect(LIST).toEqual([10, 20, 30, 40, 50, 60]);
  });
});

describe('selectAll and clearSelection', () => {
  it('adds every filtered id to the selection', () => {
    const start = toggleSelection(EMPTY_SELECTION, 99);

    const next = selectAll(start, [10, 20, 30]);

    expect(idsOf(next)).toEqual([10, 20, 30, 99]);
    expect(idsOf(start)).toEqual([99]);
  });

  it('clears the selection and the anchor', () => {
    const next = clearSelection();

    expect(idsOf(next)).toEqual([]);
    expect(next.anchor).toBeNull();
  });
});

describe('keepVisible and selectedInOrder', () => {
  it('drops the ids that are no longer listed, and returns the same selection when none', () => {
    const start = selectAll(EMPTY_SELECTION, [10, 20, 99]);

    expect(idsOf(keepVisible(start, LIST))).toEqual([10, 20]);
    const visible = selectAll(EMPTY_SELECTION, [10, 20]);
    expect(keepVisible(visible, LIST)).toBe(visible);
  });

  it('forgets an anchor that left the list', () => {
    const start = toggleSelection(EMPTY_SELECTION, 99);

    expect(keepVisible(start, LIST).anchor).toBeNull();
  });

  it('lists the selected ids in the order of the list', () => {
    const start = selectAll(EMPTY_SELECTION, [50, 10, 30]);

    expect(selectedInOrder(start, LIST)).toEqual([10, 30, 50]);
  });
});
