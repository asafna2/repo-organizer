// The repository open in the details pane; closing it gives the focus back to the list (review
// M3). Try-out 2026-11-12 (D58): each opening carries its intent, as page state only (never
// stored): what the details say first when the repository was just saved (the popup's quick save
// through the route, the sidebar's "Save a repository", or "Save in extension" on the route), and
// whether the details take the focus (code review M2: not when they open on their own beside a
// user typing in the sidebar). Opening another repository, or the same one again, or closing the
// pane ends both.
import { useCallback, useRef, useState } from 'react';
import type { RepoView } from '@/features/search/repo-view';
import type { SavedMark } from '@/shared/navigation/saved-mark';
import { TAB_ORDER_ITEM } from './use-grid-navigation';

export interface OpenIntent {
  /** What the details say first: the repository was just saved (`new`) or was there. */
  readonly notice?: SavedMark | null;
  /** Whether the details take the focus; yes by default. */
  readonly focus?: boolean;
  /**
   * Code review L1: an opening from elsewhere (the route, a save) brings its card into view; one
   * by the user (a click, Enter) is in view already and moves nothing. No by default.
   */
  readonly reveal?: boolean;
}

interface OpenState {
  readonly id: number;
  readonly notice: SavedMark | null;
  readonly focus: boolean;
  /** A new number for each opening that brings its card into view, else null. */
  readonly reveal: number | null;
}

export function useOpenRepo(views: readonly RepoView[] | null) {
  const [state, setState] = useState<OpenState | null>(null);
  const listArea = useRef<HTMLElement>(null);
  const reveals = useRef(0);
  const open = state === null ? null : (views?.find((view) => view.id === state.id) ?? null);
  const openRepo = useCallback((id: number, intent: OpenIntent = {}) => {
    reveals.current += intent.reveal === true ? 1 : 0;
    const reveal = intent.reveal === true ? reveals.current : null;
    setState({ id, notice: intent.notice ?? null, focus: intent.focus ?? true, reveal });
  }, []);
  const close = useCallback(() => {
    listArea.current?.querySelector<HTMLElement>(TAB_ORDER_ITEM)?.focus();
    setState(null);
  }, []);
  const notice = open === null ? null : (state?.notice ?? null);
  const focus = state?.focus ?? true;
  return { open, notice, focus, revealKey: state?.reveal ?? null, openRepo, close, listArea };
}
