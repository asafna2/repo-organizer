// Code review M-B: the capture marks this tab read. A saved capture goes back in the tab's history
// (capture-finish.ts), and when that entry is an earlier capture's mark (`#/capture?at=1` after
// `?at=2`), the page would read `capture/activeTab` again, find nothing pending and show an error.
// So the tab keeps the latest capture mark it read, in sessionStorage (one per tab, kept over a
// reload), and a route with a mark at or below it reads nothing. A storage that is blocked or
// holds something else only forgets.
import { isLaterVisit, isVisitMark } from '@/shared/navigation/visit';

export const CAPTURE_READ_KEY = 'capture.readMark';
/** Code review L5: how many read marks a tab keeps. */
export const CAPTURE_READ_MAX = 20;

type MarkStore = Pick<Storage, 'getItem' | 'setItem'>;

function tabStorage(): MarkStore | null {
  try {
    return window.sessionStorage;
  } catch {
    return null;
  }
}

/** The latest capture mark the tab read, or null. */
function latestRead(store: MarkStore): string | null {
  const value = store.getItem(CAPTURE_READ_KEY);
  return value !== null && isVisitMark(value) ? value : null;
}

/** Whether this tab already read the capture of `visit` or of a later mark. */
export function wasCaptureRead(
  visit: string | null,
  store: MarkStore | null = tabStorage(),
): boolean {
  if (visit === null || store === null) {
    return false;
  }
  try {
    const latest = latestRead(store);
    return latest !== null && !isLaterVisit(visit, latest);
  } catch {
    return false;
  }
}

/** Keeps `visit` as read, unless the tab read a later mark already. */
export function rememberCaptureRead(
  visit: string | null,
  store: MarkStore | null = tabStorage(),
): void {
  if (visit === null || store === null) {
    return;
  }
  try {
    if (isLaterVisit(visit, latestRead(store))) {
      store.setItem(CAPTURE_READ_KEY, visit);
    }
  } catch {
    // A blocked storage keeps nothing; the route then reads once more, as before M-B.
  }
}
