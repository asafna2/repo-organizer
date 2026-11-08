// The repository route `#/repo/<owner>/<name>` (security review M3: the injected UI sends deletions
// here): the library opens with that repository's details, found by its name without regard to
// case, once per route, so closing the pane leaves it closed. A repository the library does not
// have is reported, and the route shows "not in the library" with "Save in extension" instead.
// Code review M5: a new visit mark on the same route ("Edit in dashboard" again) opens the details
// again; a hash without a mark (a filter typed on the route) does not. M-A: only a mark later than
// every mark seen on the route is new, so Back and Forward between two marks open nothing.
import { useEffect, useRef } from 'react';
import type { LibraryPage } from '@/features/folders/folder-routes';
import type { RepoView } from '@/features/search/repo-view';
import { isLaterVisit } from '@/shared/navigation/visit';

interface Opened {
  readonly key: string;
  /** The latest visit mark seen on this route. */
  readonly visit: string | null;
}

function isNewVisit(last: Opened | null, key: string, visit: string | null): boolean {
  return last?.key !== key || (visit !== null && isLaterVisit(visit, last.visit));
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
      opened.current = { key, visit: visit ?? (last?.key === key ? last.visit : null) };
      open(match.id);
    }
  }, [key, match, open, visit]);

  return fullName !== null && views !== null && match === undefined ? fullName : null;
}
