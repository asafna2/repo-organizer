import type { ReactNode } from 'react';
import type { GridSelection } from '@/features/bulk/grid-selection';
import type { RepoView } from '@/features/search/repo-view';
import type { ListMode } from '@/features/settings/settings-schema';
import type { CardLayout } from './grid-layout';

/** D64: what a card of the grid is drawn with, besides the focusable button laid over it. */
export interface CardState {
  readonly current: boolean;
  readonly selected: boolean;
  /** The select box of the bulk selection, in selection mode. */
  readonly lead: ReactNode;
  readonly now: number;
  /** S5: the card takes two cells (the first card, with `wideFirst`). */
  readonly wide: boolean;
  /** S5: the card's button is the one of the grid in the tab order. */
  readonly tabbable: boolean;
  /** S5: puts the card's button in the tab order, so closing the details returns there. */
  readonly focusItem: () => void;
  /** S5: the pointer is over the card (told only to a grid that draws actions). */
  readonly hovered: boolean;
}

/** What the card grid and the compact list both take (RepoGrid picks one by `mode`). */
export interface RepoGridProps {
  readonly repos: readonly RepoView[];
  readonly mode: ListMode;
  /** The repository open in the details pane, or null. */
  readonly currentId: number | null;
  /** A new number for each opening from elsewhere, else null. */
  readonly revealKey?: number | null;
  readonly onOpen: (id: number) => void;
  /** The time the relative dates are measured from. */
  readonly now: number;
  /** Changes with the query: the keyboard focus then starts over at the first item. */
  readonly resetKey?: string;
  /** Phase 6: the bulk selection (a select box on each item, Space, Shift+Space, Escape). */
  readonly selection?: GridSelection;
  /** D64: the size of the cards (the index cards by default) and how a card is drawn. */
  readonly layout?: CardLayout;
  readonly renderCard?: (repo: RepoView, state: CardState) => ReactNode;
  /** S5: the first card takes two cells of the first row, with two columns or more. */
  readonly wideFirst?: boolean;
  /** S5: what a card shows over itself after its button, in the tab order (quick actions). */
  readonly renderActions?: (repo: RepoView, state: CardState) => ReactNode;
  /**
   * The room kept at the window's foot, under the page's fade (the new look's): a row the keys
   * reach stays above it, a card's (review F) and the compact list's (review Z). None by default.
   */
  readonly scrollEnd?: number;
}

/** What a card or a row takes of the bulk selection (Phase 6): its state, box and description. */
export function itemSelection(selection: GridSelection | undefined, id: number) {
  return {
    selected: selection?.ids.has(id) === true,
    onSelect: selection?.active === true ? selection.onSelect : undefined,
    describedBy: selection?.describedBy,
  };
}
