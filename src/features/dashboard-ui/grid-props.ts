import type { GridSelection } from '@/features/bulk/grid-selection';
import type { RepoView } from '@/features/search/repo-view';
import type { ListMode } from '@/features/settings/settings-schema';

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
}

/** What a card or a row takes of the bulk selection (Phase 6): its state, box and description. */
export function itemSelection(selection: GridSelection | undefined, id: number) {
  return {
    selected: selection?.ids.has(id) === true,
    onSelect: selection?.active === true ? selection.onSelect : undefined,
    describedBy: selection?.describedBy,
  };
}
