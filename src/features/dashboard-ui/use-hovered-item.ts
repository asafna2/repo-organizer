// D64 (S5, N6): the card under the pointer, by its repository's id, for the cards' quick actions.
// They are drawn only on that card and on the one in the tab order, so a grid of 10,000 cards
// mounts no hidden actions while it scrolls. One pair of listeners on the list, none per card, and
// none at all when the grid draws no actions.
import { useState, type PointerEvent } from 'react';
import type { RepoView } from '@/features/search/repo-view';

export interface HoverListeners {
  readonly onPointerOver?: (event: PointerEvent<HTMLElement>) => void;
  readonly onPointerLeave?: () => void;
}

export interface HoveredItem {
  /** The repository whose card is under the pointer, or null. */
  readonly hoverId: number | null;
  readonly listeners: HoverListeners;
}

/** The index in the list of the card that holds `target`, from its button, or -1. */
function itemIndexOf(target: EventTarget): number {
  if (!(target instanceof Element)) {
    return -1;
  }
  const button = target.closest('li')?.querySelector('[data-nav-index]');
  const index = Number(button?.getAttribute('data-nav-index') ?? -1);
  return Number.isInteger(index) ? index : -1;
}

export function useHoveredItem(repos: readonly RepoView[], enabled: boolean): HoveredItem {
  const [hoverId, setHoverId] = useState<number | null>(null);
  if (!enabled) {
    return { hoverId: null, listeners: {} };
  }
  return {
    hoverId,
    listeners: {
      onPointerOver: (event) => {
        setHoverId(repos[itemIndexOf(event.target)]?.id ?? null);
      },
      onPointerLeave: () => {
        setHoverId(null);
      },
    },
  };
}
