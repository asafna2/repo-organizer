// The selection of the bulk bar (FR-10, T6.03): which repositories a bulk action will act on.
// Pure functions over an immutable value, so the dashboard can keep it in React state: a click
// toggles one repository and makes it the anchor; a shift-click gives every repository from the
// anchor to the clicked one, in the order of the list on screen, the state the clicked one takes
// (select or clear, as mail clients do); "select all" adds everything that passed the filters.
// Ids that a new filter hides can be dropped with `keepVisible`, so an action never reaches a
// repository the user cannot see.

export interface Selection {
  readonly ids: ReadonlySet<number>;
  /** The last repository clicked: where a shift range starts; null before the first click. */
  readonly anchor: number | null;
}

export const EMPTY_SELECTION: Selection = Object.freeze({
  ids: new Set<number>(),
  anchor: null,
});

export function isSelected(selection: Selection, id: number): boolean {
  return selection.ids.has(id);
}

function withIds(ids: ReadonlySet<number>, anchor: number | null): Selection {
  return { ids, anchor };
}

export function toggleSelection(selection: Selection, id: number): Selection {
  const ids = isSelected(selection, id)
    ? new Set([...selection.ids].filter((selected) => selected !== id))
    : new Set([...selection.ids, id]);
  return withIds(ids, id);
}

/**
 * Shift-click on `id`: every id between the anchor and `id` in `orderedIds` takes the state the
 * clicked one takes. Without an anchor in the list it is a plain toggle; an id that is not listed
 * changes nothing.
 */
export function selectRange(
  selection: Selection,
  orderedIds: readonly number[],
  id: number,
): Selection {
  const to = orderedIds.indexOf(id);
  if (to === -1) {
    return selection;
  }
  const from = selection.anchor === null ? -1 : orderedIds.indexOf(selection.anchor);
  if (from === -1) {
    return toggleSelection(selection, id);
  }
  const range: ReadonlySet<number> = new Set(
    orderedIds.slice(Math.min(from, to), Math.max(from, to) + 1),
  );
  const ids = isSelected(selection, id)
    ? new Set([...selection.ids].filter((selected) => !range.has(selected)))
    : new Set([...selection.ids, ...range]);
  return withIds(ids, id);
}

/** Adds every id that passed the filters; the anchor stays. */
export function selectAll(selection: Selection, filteredIds: readonly number[]): Selection {
  return withIds(new Set([...selection.ids, ...filteredIds]), selection.anchor);
}

export function clearSelection(): Selection {
  return withIds(new Set<number>(), null);
}

/** Drops the ids that are not listed any more; the same selection when every id still is. */
export function keepVisible(selection: Selection, listedIds: readonly number[]): Selection {
  const listed: ReadonlySet<number> = new Set(listedIds);
  const ids = [...selection.ids].filter((id) => listed.has(id));
  const anchor =
    selection.anchor !== null && listed.has(selection.anchor) ? selection.anchor : null;
  return ids.length === selection.ids.size && anchor === selection.anchor
    ? selection
    : withIds(new Set(ids), anchor);
}

/** The selected ids in the order of the list (what a bulk action plans over). */
export function selectedInOrder(
  selection: Selection,
  orderedIds: readonly number[],
): readonly number[] {
  return orderedIds.filter((id) => selection.ids.has(id));
}
