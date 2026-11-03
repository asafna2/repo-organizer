// What the card grid and the compact list need of the bulk selection (FR-10, T6.08); stub until
// the implementation.
import type { KeyboardEvent } from 'react';

export interface GridSelection {
  readonly ids: ReadonlySet<number>;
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
  throw new Error(`not implemented: ${key} ${String(shiftKey)}`);
}
