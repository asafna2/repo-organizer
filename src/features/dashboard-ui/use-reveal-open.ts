// Try-out 2026-11-12: a repository opened from elsewhere (the sidebar's "Save a repository", the
// repository route of the popup's quick save) may sit far down the virtual list, outside the DOM.
// Its card or row scrolls to the middle of the window once for each opening; one already in view
// stays where it is, and a list that changes order later (a sync) does not move the page again.
// It waits for the list's measured width, since the grid's columns (and so the row) follow it.
import type { Virtualizer } from '@tanstack/react-virtual';
import { useEffect, useMemo, useRef } from 'react';

export interface RevealOptions {
  readonly virtualizer: Pick<Virtualizer<Window, Element>, 'getOffsetForIndex' | 'scrollToIndex'>;
  readonly repos: readonly { readonly id: number }[];
  /** The repository open in the details pane, or null. */
  readonly openId: number | null;
  /** Items per virtual row: the card grid's columns, 1 for the compact list. */
  readonly columns: number;
  /** Whether the list has been measured (a width above 0). */
  readonly measured: boolean;
}

export function useRevealOpen(options: RevealOptions): void {
  const { virtualizer, repos, openId, columns, measured } = options;
  const index = useMemo(
    () => (openId === null ? -1 : repos.findIndex((repo) => repo.id === openId)),
    [repos, openId],
  );
  const row = index < 0 || !measured ? null : Math.floor(index / Math.max(1, columns));
  const revealed = useRef<number | null>(null);
  useEffect(() => {
    if (openId === null) {
      revealed.current = null;
    } else if (row !== null && revealed.current !== openId) {
      revealed.current = openId;
      const align = virtualizer.getOffsetForIndex(row, 'auto')?.[1] ?? 'auto';
      if (align !== 'auto') {
        virtualizer.scrollToIndex(row, { align: 'center' });
      }
    }
  }, [virtualizer, row, openId]);
}
