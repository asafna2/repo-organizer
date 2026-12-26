// Try-out 2026-11-12: a repository opened from elsewhere (the sidebar's "Save a repository", the
// repository route of the popup's quick save) may sit far down the virtual list, outside the DOM.
// Its card or row scrolls to the middle of the window once for each such opening (`revealKey`);
// one already in view stays where it is. It waits for the list's measured width, since the
// grid's columns (and so the row) follow it. The details pane that opens beside a wide list takes
// its room, so the open card moves to another row right after the opening (the E2E run of
// 2026-11-12): a change of the columns within REVEAL_SETTLE_MS of the opening looks again. Code
// review L1: an opening by the user (a click, Enter) never scrolls, and neither does a later
// change of the columns (a resize while the user browses) or of the order (a sync).
import type { Virtualizer } from '@tanstack/react-virtual';
import { useEffect, useMemo, useRef } from 'react';
import { gridCells, rowOf } from './grid-layout';

/** How long after an opening a change of the columns still brings the open card into view. */
export const REVEAL_SETTLE_MS = 1000;

export interface RevealOptions {
  readonly virtualizer: Pick<Virtualizer<Window, Element>, 'getOffsetForIndex' | 'scrollToIndex'>;
  readonly repos: readonly { readonly id: number }[];
  /** The repository open in the details pane, or null. */
  readonly openId: number | null;
  /** A new number for each opening from elsewhere, else null (an opening by the user). */
  readonly revealKey: number | null;
  /** Items per virtual row: the card grid's columns, 1 for the compact list. */
  readonly columns: number;
  /** Whether the list has been measured (a width above 0). */
  readonly measured: boolean;
  /** D64 (S5): the first item takes two cells of the first row. */
  readonly wide?: boolean;
}

interface Revealed {
  readonly key: number;
  readonly columns: number;
  /** When the opening was first brought into view (performance.now). */
  readonly at: number;
}

function shouldReveal(last: Revealed | null, key: number, columns: number, now: number): boolean {
  if (last?.key !== key) {
    return true;
  }
  return last.columns !== columns && now - last.at < REVEAL_SETTLE_MS;
}

export function useRevealOpen(options: RevealOptions): void {
  const { virtualizer, repos, openId, revealKey, columns, measured, wide = false } = options;
  const index = useMemo(
    () => (openId === null ? -1 : repos.findIndex((repo) => repo.id === openId)),
    [repos, openId],
  );
  const row = index < 0 || !measured ? null : rowOf(index, gridCells(Math.max(1, columns), wide));
  const revealed = useRef<Revealed | null>(null);
  useEffect(() => {
    if (revealKey === null || row === null) {
      return;
    }
    const now = performance.now();
    const last = revealed.current;
    const reveal = shouldReveal(last, revealKey, columns, now);
    revealed.current = { key: revealKey, columns, at: last?.key === revealKey ? last.at : now };
    const align = reveal ? (virtualizer.getOffsetForIndex(row, 'auto')?.[1] ?? 'auto') : 'auto';
    if (align !== 'auto') {
      virtualizer.scrollToIndex(row, { align: 'center' });
    }
  }, [virtualizer, row, revealKey, columns]);
}
