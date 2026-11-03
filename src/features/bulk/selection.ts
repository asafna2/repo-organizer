// The selection of the bulk bar (FR-10, T6.03).

export interface Selection {
  readonly ids: ReadonlySet<number>;
  readonly anchor: number | null;
}

function notImplemented(): never {
  throw new Error('not implemented');
}

export const EMPTY_SELECTION: Selection = { ids: new Set<number>(), anchor: null };

export const isSelected: (selection: Selection, id: number) => boolean = notImplemented;

export const toggleSelection: (selection: Selection, id: number) => Selection = notImplemented;

export const selectRange: (
  selection: Selection,
  orderedIds: readonly number[],
  id: number,
) => Selection = notImplemented;

export const selectAll: (selection: Selection, filteredIds: readonly number[]) => Selection =
  notImplemented;

export const clearSelection: () => Selection = notImplemented;

export const keepVisible: (selection: Selection, listedIds: readonly number[]) => Selection =
  notImplemented;

export const selectedInOrder: (
  selection: Selection,
  orderedIds: readonly number[],
) => readonly number[] = notImplemented;
