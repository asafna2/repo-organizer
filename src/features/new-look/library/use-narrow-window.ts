// D64 (review G): under 1100px the details sheet (460px) covers most of the grid, with no room
// kept beside it (page.css), so there it is a modal: the library behind is inert, under a
// backdrop, and the sheet keeps the focus. Pages with no matchMedia (jsdom) read as wide.
// Review W: the modal never edits `inert` by hand. Escape closes it wherever the focus is, and
// once it is gone, a focus its closing dropped on the page's body goes back to the library.
// Review AF: Escape in the "Save a repo" dialog over the modal is the dialog's. Review AH: a window
// that widens under the open sheet leaves the focus where it is.
import { useCallback, useEffect, useLayoutEffect, useRef, useSyncExternalStore } from 'react';
import { flushSync } from 'react-dom';
import { dialogOpen } from './use-search-shortcut';

/** The windows where the sheet covers the grid; page.css keeps its room from 1100px. */
export const SHEET_ROOM_QUERY = '(max-width: 1099.98px)';

function sheetRoom(): MediaQueryList | undefined {
  const host = globalThis as Partial<Pick<typeof globalThis, 'matchMedia'>>;
  return host.matchMedia?.(SHEET_ROOM_QUERY);
}

function subscribe(onChange: () => void): () => void {
  const list = sheetRoom();
  list?.addEventListener('change', onChange);
  return () => {
    list?.removeEventListener('change', onChange);
  };
}

/** Whether the window is too narrow for the sheet to sit beside the grid; follows its changes. */
export function useNarrowWindow(): boolean {
  return useSyncExternalStore(subscribe, () => sheetRoom()?.matches ?? false);
}

/** Escape closes the modal, unless a part of the page or an open dialog took the key first. */
function useModalEscape(modal: boolean, close: () => void): void {
  useEffect(() => {
    if (!modal) {
      return undefined;
    }
    const onKey = (event: KeyboardEvent): void => {
      if (event.key === 'Escape' && !event.defaultPrevented && !dialogOpen()) {
        event.preventDefault();
        close();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
    };
  }, [modal, close]);
}

function focusLost(): boolean {
  return document.activeElement === null || document.activeElement === document.body;
}

/**
 * The details, or the route's notice, as a modal: whether they are one, and a close that says
 * where the focus goes once the modal is gone (review AB: the search, which is inert until then).
 * Closing the details gives the focus back to the card before React draws again
 * (use-open-repo.ts), which the inert library refuses: in the commit that takes the inert off, a
 * focus left on the body goes to `refocus` instead; only when the sheet closed, not when the window
 * widened under it.
 */
export function useSheetModal(sheet: boolean, close: () => void, refocus: () => void) {
  const modal = useNarrowWindow() && sheet;
  const was = useRef(modal);
  const next = useRef<(() => void) | null>(null);
  useLayoutEffect(() => {
    const closed = was.current && !sheet;
    was.current = modal;
    if (closed) {
      const focus = next.current ?? (focusLost() ? refocus : null);
      focus?.();
    }
  }, [modal, sheet, refocus]);
  useModalEscape(modal, close);
  const closeThen = useCallback(
    (focus: () => void) => {
      next.current = focus;
      flushSync(close);
      next.current = null;
    },
    [close],
  );
  return { modal, closeThen };
}
