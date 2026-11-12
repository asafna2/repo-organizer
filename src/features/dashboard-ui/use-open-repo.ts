// The repository open in the details pane; closing it gives the focus back to the list (review
// M3). Try-out 2026-11-12 (D58): it also keeps what the details say first when the repository was
// just saved (the popup's quick save through the route, the sidebar's "Save a repository", or
// "Save in extension" on the route): page state only, never stored. Opening another repository,
// or the same one again, or closing the pane ends it.
import { useCallback, useRef, useState } from 'react';
import type { RepoView } from '@/features/search/repo-view';
import type { SavedMark } from '@/shared/navigation/saved-mark';
import { TAB_ORDER_ITEM } from './use-grid-navigation';

interface OpenState {
  readonly id: number;
  readonly notice: SavedMark | null;
}

export function useOpenRepo(views: readonly RepoView[] | null) {
  const [state, setState] = useState<OpenState | null>(null);
  const listArea = useRef<HTMLElement>(null);
  const open = state === null ? null : (views?.find((view) => view.id === state.id) ?? null);
  /** Opens `id`; `notice` when it was just saved. */
  const openRepo = useCallback((id: number, notice: SavedMark | null = null) => {
    setState({ id, notice });
  }, []);
  const close = useCallback(() => {
    listArea.current?.querySelector<HTMLElement>(TAB_ORDER_ITEM)?.focus();
    setState(null);
  }, []);
  const notice = open === null ? null : (state?.notice ?? null);
  return { open, notice, openRepo, close, listArea };
}
