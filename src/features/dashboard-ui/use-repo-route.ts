// The repository route `#/repo/<owner>/<name>` (security review M3: the injected UI sends deletions
// here): the library opens with that repository's details, found by its name without regard to
// case, once per route, so closing the pane leaves it closed. A repository the library does not
// have is reported, and the route shows "not in the library" with "Save in extension" instead.
// Code review M5: a new visit mark on the same route ("Edit in dashboard" again) opens the details
// again; a hash without a mark (a filter typed on the route) does not. M-A: a mark seen on the
// route before is no new visit, so Back and Forward between two marks open nothing. Code review
// L5: seen, not earlier by the clock, so a clock set backwards cannot hide a new visit.
import { useEffect, useRef } from 'react';
import type { LibraryPage } from '@/features/folders/folder-routes';
import type { RepoView } from '@/features/search/repo-view';

/** The visit marks one route keeps, at most; the oldest leaves first. */
const SEEN_MAX = 50;

interface Opened {
  readonly key: string;
  /** The visit marks seen on this route, oldest first. */
  readonly seen: readonly string[];
}

function isNewVisit(last: Opened | null, key: string, visit: string | null): boolean {
  return last?.key !== key || (visit !== null && !last.seen.includes(visit));
}

function seenWith(last: Opened | null, key: string, visit: string | null): readonly string[] {
  const seen = last?.key === key ? last.seen : [];
  return visit === null ? seen : [...seen.filter((mark) => mark !== visit), visit].slice(-SEEN_MAX);
}

/** The full name of the route's repository when the library does not have it, else null. */
export function useRepoRoute(
  page: LibraryPage,
  views: readonly RepoView[] | null,
  open: (id: number) => void,
  visit: string | null = null,
): string | null {
  const fullName = page.kind === 'repo' ? page.fullName : null;
  const key = fullName?.toLowerCase() ?? null;
  const match =
    key === null || views === null
      ? undefined
      : views.find((view) => view.fullName.toLowerCase() === key);
  const opened = useRef<Opened | null>(null);

  useEffect(() => {
    if (key === null) {
      opened.current = null;
      return;
    }
    const last = opened.current;
    if (match !== undefined && isNewVisit(last, key, visit)) {
      opened.current = { key, seen: seenWith(last, key, visit) };
      open(match.id);
    }
  }, [key, match, open, visit]);

  return fullName !== null && views !== null && match === undefined ? fullName : null;
}
