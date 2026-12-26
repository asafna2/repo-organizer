// Phase 4 (T4.07, T4.08, T4.20): the library's place in the URL hash and the moves between its
// views. A folder is a route (`#/folders/:id`), so its views are the hash's query with that
// folder's filter added (the hash itself never carries it, so "Clear" keeps the folder); the
// unsorted view (FR-07) and an owner (FR-20) are filters of the library route. Choosing one view
// of the sidebar leaves the others, as in Main.dc.html (the 'not in any list' filter too, Phase 4
// review M6), and keeps the search text and the sort. The unsorted view starts from no other
// filter and no text (review L6), so its count is the sidebar's and the queue's; the sort stays.
// Try-out 2026-11-08: one tag of the sidebar (`tags=<id>`) is a view the same way, and clearing
// it keeps the place and the rest of the query.
import { useMemo } from 'react';
import { folderRoute, libraryPageOf, type LibraryPage } from '@/features/folders/folder-routes';
import { DUE_PAGE_ROUTE } from '@/features/follow-ups/due-route';
import type { RepoFilters } from '@/features/search/filters';
import { DEFAULT_QUERY, DEFAULT_ROUTE, type RepoQuery } from '@/features/search/query-state';
import { scopeOf, withScope, type LibraryScope } from './library-scopes';
import { useHashState, type HashStateApi } from './use-hash-state';

export interface LibraryRouteState extends Pick<
  HashStateApi,
  'query' | 'setQuery' | 'navigate' | 'visit' | 'saved' | 'consumeSaved'
> {
  readonly page: LibraryPage;
  /** The query the list shows: the hash's, with the route's folder. */
  readonly effective: RepoQuery;
  /** The library view the sidebar marks, or null while a folder, owner or queue is shown. */
  readonly scope: LibraryScope | null;
  readonly selectScope: (scope: LibraryScope) => void;
  readonly openFolder: (id: string) => void;
  readonly showUnsorted: () => void;
  readonly selectOwner: (login: string) => void;
  /** Phase 5: opens the follow-up view (`#/due`, T5.07). */
  readonly showDue: () => void;
  /** Try-out 2026-11-08: shows the library with one tag (the sidebar's tags). */
  readonly selectTag: (id: string) => void;
  /** Ends the tag filter, keeping the place and the rest of the query. */
  readonly clearTags: () => void;
  /** Review W: leaves a repository's route for the library under it, the query kept. */
  readonly leaveRepo: () => void;
}

/** The tag part of the filters, off (try-out 2026-11-08: a tag is a view of its own). */
function withoutTags(filters: RepoFilters): RepoFilters {
  const { tags, tagMode, untagged } = DEFAULT_QUERY.filters;
  return { ...filters, tags, tagMode, untagged };
}

function withoutViews(filters: RepoFilters): RepoFilters {
  return { ...withoutTags(filters), folder: null, unsorted: false, owner: null, notInList: false };
}

function organized(page: LibraryPage, filters: RepoFilters): boolean {
  return (
    page.kind !== 'library' ||
    filters.folder !== null ||
    filters.unsorted ||
    filters.owner !== null ||
    filters.tags.length > 0
  );
}

export function useLibraryRoute(): LibraryRouteState {
  const { route, query, visit, saved, setQuery, navigate, go, consumeSaved } = useHashState();
  const page = useMemo(() => libraryPageOf(route), [route]);
  const folderId = page.kind === 'folder' ? page.id : null;
  const effective = useMemo(
    () =>
      folderId === null ? query : { ...query, filters: { ...query.filters, folder: folderId } },
    [query, folderId],
  );
  const library = (filters: RepoFilters): void => {
    go(DEFAULT_ROUTE, { ...query, filters });
  };
  const fresh = withScope(withoutViews(query.filters), 'all');
  const unsortedOnly = { ...DEFAULT_QUERY.filters, unsorted: true };
  return {
    ...{ page, query, visit, saved, consumeSaved, effective, setQuery, navigate },
    scope: organized(page, query.filters) ? null : scopeOf(query.filters),
    selectScope: (scope) => {
      library(withScope(withoutViews(query.filters), scope));
    },
    openFolder: (id) => {
      navigate(folderRoute(id));
    },
    showUnsorted: () => {
      go(DEFAULT_ROUTE, { ...DEFAULT_QUERY, sort: query.sort, filters: unsortedOnly });
    },
    selectOwner: (login) => {
      library({ ...fresh, owner: login });
    },
    showDue: () => {
      navigate(DUE_PAGE_ROUTE);
    },
    selectTag: (id) => {
      library({ ...fresh, tags: [id] });
    },
    clearTags: () => {
      setQuery({ ...query, filters: withoutTags(query.filters) });
    },
    leaveRepo: () => {
      go(DEFAULT_ROUTE, query);
    },
  };
}
