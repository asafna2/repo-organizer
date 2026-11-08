// Code review M-B: the capture marks this tab read. A saved capture goes back in the tab's history
// (capture-finish.ts), and when that entry is an earlier capture's mark (`#/capture?at=1` after
// `?at=2`), the page would read `capture/activeTab` again, find nothing pending and show an error.
// So the tab keeps the capture marks it read, in sessionStorage (one list per tab, kept over a
// reload), and a route with one of them reads nothing. Code review L5: membership, not the clock's
// order, so a clock set backwards cannot hide a new capture; the newest 20 marks are kept, and the
// single mark an earlier build kept still counts. A storage that is blocked or holds something
// else only forgets.
import { z } from 'zod';
import { isVisitMark } from '@/shared/navigation/visit';

export const CAPTURE_READ_KEY = 'capture.readMark';
/** Code review L5: how many read marks a tab keeps. */
export const CAPTURE_READ_MAX = 20;

type MarkStore = Pick<Storage, 'getItem' | 'setItem'>;

const marksSchema = z.array(z.string().refine(isVisitMark)).max(CAPTURE_READ_MAX * 2);

function tabStorage(): MarkStore | null {
  try {
    return window.sessionStorage;
  } catch {
    return null;
  }
}

function parseMarks(value: string): readonly string[] {
  try {
    const parsed = marksSchema.safeParse(JSON.parse(value));
    return parsed.success ? parsed.data : [];
  } catch {
    return [];
  }
}

/** The capture marks the tab read, oldest first; the one mark of an earlier build too. */
function readMarks(store: MarkStore): readonly string[] {
  const value = store.getItem(CAPTURE_READ_KEY);
  if (value === null) {
    return [];
  }
  return isVisitMark(value) ? [value] : parseMarks(value);
}

/** Whether this tab already read the capture of `visit`. */
export function wasCaptureRead(
  visit: string | null,
  store: MarkStore | null = tabStorage(),
): boolean {
  if (visit === null || store === null) {
    return false;
  }
  try {
    return readMarks(store).includes(visit);
  } catch {
    return false;
  }
}

/** Keeps `visit` as read, with the newest CAPTURE_READ_MAX marks. */
export function rememberCaptureRead(
  visit: string | null,
  store: MarkStore | null = tabStorage(),
): void {
  if (visit === null || store === null) {
    return;
  }
  try {
    const others = readMarks(store).filter((mark) => mark !== visit);
    store.setItem(CAPTURE_READ_KEY, JSON.stringify([...others, visit].slice(-CAPTURE_READ_MAX)));
  } catch {
    // A blocked storage keeps nothing; the route then reads once more, as before M-B.
  }
}
