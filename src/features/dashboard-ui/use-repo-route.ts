// The repository route `#/repo/<owner>/<name>` (security review M3: the injected UI sends deletions
// here): the library opens with that repository's details, found by its name without regard to
// case, once per route, so closing the pane leaves it closed. A repository the library does not
// have is reported, and the route shows "not in the library" with "Save in extension" instead.
import { useEffect, useRef } from 'react';
import type { LibraryPage } from '@/features/folders/folder-routes';
import type { RepoView } from '@/features/search/repo-view';

/** The full name of the route's repository when the library does not have it, else null. */
export function useRepoRoute(
  page: LibraryPage,
  views: readonly RepoView[] | null,
  open: (id: number) => void,
): string | null {
  const fullName = page.kind === 'repo' ? page.fullName : null;
  const key = fullName?.toLowerCase() ?? null;
  const match =
    key === null || views === null
      ? undefined
      : views.find((view) => view.fullName.toLowerCase() === key);
  const opened = useRef<string | null>(null);

  useEffect(() => {
    if (key === null) {
      opened.current = null;
      return;
    }
    if (match !== undefined && opened.current !== key) {
      opened.current = key;
      open(match.id);
    }
  }, [key, match, open]);

  return fullName !== null && views !== null && match === undefined ? fullName : null;
}
