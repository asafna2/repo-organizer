// The dashboard route and query in the URL hash (Phase 2, step 5): `#<route>?<params>`, parsed by
// search/query-state.ts. A filter, sort or route change adds a history entry, so the back button
// restores the previous view; search typing replaces the entry instead of adding one per pause.
// Code review M5: the hash may carry a visit mark (`at`), which a page uses to read its route
// again; writing a query drops it.
import { useCallback, useMemo, useSyncExternalStore } from 'react';
import {
  DEFAULT_QUERY,
  formatHash,
  parseHash,
  type RepoQuery,
} from '@/features/search/query-state';
import { savedMarkOf, withoutSavedMark, type SavedMark } from '@/shared/navigation/saved-mark';
import { visitOf } from '@/shared/navigation/visit';

export interface SetQueryOptions {
  /** Replace the current history entry instead of adding one. */
  readonly replace?: boolean;
}

export interface HashStateApi {
  readonly route: string;
  readonly query: RepoQuery;
  /** The visit mark of the hash (code review M5), or null. */
  readonly visit: string | null;
  /** Try-out 2026-11-12: the "just saved" mark of a repository route (saved-mark.ts), or null. */
  readonly saved: SavedMark | null;
  readonly setQuery: (query: RepoQuery, options?: SetQueryOptions) => void;
  /** Goes to another route with the default query. */
  readonly navigate: (route: string, options?: SetQueryOptions) => void;
  /** Goes to another route with this query (Phase 4: an owner chosen in a folder's view). */
  readonly go: (route: string, query: RepoQuery, options?: SetQueryOptions) => void;
  /** Code review M1: takes the "just saved" mark off the hash in place, keeping the visit mark. */
  readonly consumeSaved: () => void;
}

function subscribe(onChange: () => void): () => void {
  window.addEventListener('hashchange', onChange);
  return () => {
    window.removeEventListener('hashchange', onChange);
  };
}

function readHash(): string {
  return window.location.hash;
}

function readServerHash(): string {
  return '';
}

/** Writes the hash and tells every subscriber at once (pushState and replaceState are silent). */
export function writeHash(hash: string, replace: boolean): void {
  if (hash === window.location.hash) {
    return;
  }
  if (replace) {
    window.history.replaceState(null, '', hash);
  } else {
    window.history.pushState(null, '', hash);
  }
  window.dispatchEvent(new HashChangeEvent('hashchange'));
}

export function useHashState(): HashStateApi {
  const hash = useSyncExternalStore(subscribe, readHash, readServerHash);
  const { route, query } = useMemo(() => parseHash(hash), [hash]);

  const setQuery = useCallback(
    (next: RepoQuery, options: SetQueryOptions = {}) => {
      writeHash(formatHash(route, next), options.replace === true);
    },
    [route],
  );

  const navigate = useCallback((next: string, options: SetQueryOptions = {}) => {
    writeHash(formatHash(next, DEFAULT_QUERY), options.replace === true);
  }, []);

  const go = useCallback((next: string, nextQuery: RepoQuery, options: SetQueryOptions = {}) => {
    writeHash(formatHash(next, nextQuery), options.replace === true);
  }, []);

  const consumeSaved = useCallback(() => {
    writeHash(withoutSavedMark(window.location.hash), true);
  }, []);

  return {
    ...{ route, query, visit: visitOf(hash), saved: savedMarkOf(hash) },
    ...{ setQuery, navigate, go, consumeSaved },
  };
}
