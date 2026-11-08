// The bulk selection of a library list (FR-10, T6.08), over selection.ts. It lives in the library
// pane, above the grid and the compact list, so it survives scrolling (the virtual items come and
// go) and a switch of the view mode. Repositories that leave the list shown (a filter, a search, a
// folder change, an apply that moves them out) leave the selection for good (`keepVisible`), so an
// action never reaches a repository the user cannot see. The handlers keep their identity while
// the list stays, so the memoized cards and rows do not render again for every click. NFR-04:
// the select boxes show in selection mode only, which the toggle and any selection start (Space
// on the focused item, a box, select all); it stays after Clear and ends with the toggle, which
// clears the selection too.
import { useCallback, useId, useMemo, useState, type KeyboardEvent } from 'react';
import {
  EMPTY_SELECTION,
  clearSelection,
  keepVisible,
  selectAll,
  selectRange,
  selectedInOrder,
  toggleSelection,
  type Selection,
} from './selection';
import { navIndexOf, selectionKeyOf, type GridSelection } from './grid-selection';

export interface BulkSelection {
  /** The selected ids, in the order of the list. */
  readonly selectedIds: readonly number[];
  /** The id of the hidden "Selected" text the selected items' buttons point to (review M4). */
  readonly selectedTextId: string;
  readonly count: number;
  /** Every repository shown is selected (and at least one is shown). */
  readonly allSelected: boolean;
  readonly selectAll: () => void;
  readonly clear: () => void;
  /** Selection mode: the cards and rows show their select boxes. */
  readonly selecting: boolean;
  /** The "Select" toggle: starts selection mode, or ends it and clears the selection. */
  readonly toggleSelecting: () => void;
  /** What the grid and the list take. */
  readonly grid: GridSelection;
}

/**
 * The selection, pruned to the list in render (React's "adjust state on a prop change"). The
 * pruning reads the whole list, so it runs only when the selection or the list changes. Another
 * view of the route (a folder after another, `viewKey`) starts a new selection, as the grid's
 * focus does (review L11).
 */
function usePrunedSelection(orderedIds: readonly number[], viewKey: string) {
  const [raw, setRaw] = useState<Selection>(EMPTY_SELECTION);
  const [key, setKey] = useState(viewKey);
  const pruned = useMemo(() => keepVisible(raw, orderedIds), [raw, orderedIds]);
  if (key !== viewKey) {
    setKey(viewKey);
    setRaw(EMPTY_SELECTION);
  } else if (pruned !== raw) {
    setRaw(pruned);
  }
  return [key === viewKey ? pruned : EMPTY_SELECTION, setRaw] as const;
}

/** Space, Shift+Space and Escape on the list item that holds the roving focus. */
function useSelectionKeys(
  selection: Selection,
  onSelect: (id: number, range: boolean) => void,
  onClear: () => void,
): GridSelection['onKey'] {
  return useCallback(
    (event: KeyboardEvent<HTMLElement>, items: readonly { readonly id: number }[]): boolean => {
      const index = navIndexOf(event.target);
      const key = selectionKeyOf(event.key, event.shiftKey);
      const id = index === null ? undefined : items[index]?.id;
      // Escape with nothing selected is not the list's key: a pane or a dialog may want it.
      if (key === null || id === undefined || (key === 'clear' && selection.ids.size === 0)) {
        return false;
      }
      // Review L10: a held Space toggles once, not on every repeat.
      if (event.repeat) {
        return stop(event);
      }
      if (key === 'clear') {
        onClear();
      } else {
        onSelect(id, key === 'range');
      }
      return stop(event);
    },
    [selection, onSelect, onClear],
  );
}

/** What the grid takes, the same object while its parts stay. */
function useGrid(parts: Omit<GridSelection, 'describedBy'>, describedBy: string): GridSelection {
  const { ids, active, onSelect, onKey } = parts;
  return useMemo(
    () => ({ ids, active, onSelect, onKey, describedBy }),
    [ids, active, onSelect, onKey, describedBy],
  );
}

/** A change of the selection, which starts selection mode, and a click or key on one item. */
function useSelect(
  orderedIds: readonly number[],
  setSelection: (next: (current: Selection) => Selection) => void,
  setMode: (mode: boolean) => void,
) {
  const update = useCallback(
    (next: (current: Selection) => Selection) => {
      setMode(true);
      setSelection((current) => next(keepVisible(current, orderedIds)));
    },
    [orderedIds, setSelection, setMode],
  );
  const onSelect = useCallback(
    (id: number, range: boolean) => {
      update((current) =>
        range ? selectRange(current, orderedIds, id) : toggleSelection(current, id),
      );
    },
    [update, orderedIds],
  );
  return { update, onSelect };
}

export function useBulkSelection(
  shown: readonly { readonly id: number }[],
  viewKey = '',
): BulkSelection {
  const orderedIds = useMemo(() => shown.map((item) => item.id), [shown]);
  const [selection, setSelection] = usePrunedSelection(orderedIds, viewKey);
  const [mode, setMode] = useState(false);
  const selecting = mode || selection.ids.size > 0;
  const { update, onSelect } = useSelect(orderedIds, setSelection, setMode);
  const clear = useCallback(() => {
    setSelection(clearSelection());
  }, [setSelection]);
  const onKey = useSelectionKeys(selection, onSelect, clear);
  const selectedTextId = useId();
  const grid = useGrid({ ids: selection.ids, active: selecting, onSelect, onKey }, selectedTextId);
  const selectedIds = useMemo(
    () => selectedInOrder(selection, orderedIds),
    [selection, orderedIds],
  );
  return {
    selectedIds,
    selectedTextId,
    count: selection.ids.size,
    allSelected: orderedIds.length > 0 && selection.ids.size === orderedIds.length,
    selectAll: () => {
      update((current) => selectAll(current, orderedIds));
    },
    clear,
    selecting,
    toggleSelecting: () => {
      setMode(!selecting);
      if (selecting) {
        clear();
      }
    },
    grid,
  };
}

function stop(event: KeyboardEvent<HTMLElement>): true {
  event.preventDefault();
  event.stopPropagation();
  return true;
}
