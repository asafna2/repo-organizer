// D64 (review G): under 1100px the details sheet (460px) covers most of the grid, with no room
// kept beside it (page.css), so there it is a modal: the library behind is inert, under a
// backdrop, and the sheet keeps the focus. Pages with no matchMedia (jsdom) read as wide.
import { useCallback, useRef, useSyncExternalStore } from 'react';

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

/**
 * The details as a modal: whether they are one, the page part whose children go inert, and a
 * close that takes them out of inert first. Closing gives the focus back to the card before
 * React draws again (use-open-repo.ts), and an inert part takes no focus.
 */
export function useSheetModal(sheet: boolean, close: () => void) {
  const narrow = useNarrowWindow();
  const app = useRef<HTMLDivElement>(null);
  const closeModal = useCallback(() => {
    app.current?.querySelectorAll(':scope > [inert]').forEach((part) => {
      part.removeAttribute('inert');
    });
    close();
  }, [close]);
  return { modal: narrow && sheet, app, close: closeModal };
}
