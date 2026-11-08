// What the card grid and the compact list need of the bulk selection (FR-10, T6.08): which
// repositories are selected, what a click on a select box does, and the selection keys of a
// focused item. The keys are the list's own: Space toggles the focused repository, Shift+Space
// selects the range from the anchor in the order on screen, Escape clears. They act only on the
// list item that holds the roving focus (`data-nav-index`), so Space on another control (a select
// box, a field) keeps its own meaning.
import type { KeyboardEvent } from 'react';

export interface GridSelection {
  readonly ids: ReadonlySet<number>;
  /**
   * Selection mode: the cards and rows show their select boxes only then (NFR-04), so a list
   * that is only scrolled mounts none. The selection keys work in and out of it.
   */
  readonly active: boolean;
  /** The id of the hidden "Selected" text that describes a selected item's button (review M4). */
  readonly describedBy?: string;
  /** A click on the select box of `id`; `range` when Shift was held. */
  readonly onSelect: (id: number, range: boolean) => void;
  /** A key on a list item: true when it was a selection key and was handled. */
  readonly onKey: (
    event: KeyboardEvent<HTMLElement>,
    items: readonly { readonly id: number }[],
  ) => boolean;
}

export type SelectionKey = 'toggle' | 'range' | 'clear';

/** The selection meaning of a key on a list item, or null. */
export function selectionKeyOf(key: string, shiftKey: boolean): SelectionKey | null {
  if (key === ' ' || key === 'Spacebar') {
    return shiftKey ? 'range' : 'toggle';
  }
  return key === 'Escape' ? 'clear' : null;
}

/** The index in the list of the item a key event came from, or null for any other element. */
export function navIndexOf(target: EventTarget | null): number | null {
  if (!(target instanceof HTMLElement) || !target.matches('[data-nav-index]')) {
    return null;
  }
  const index = Number(target.dataset.navIndex);
  return Number.isInteger(index) && index >= 0 ? index : null;
}
