// The library screen's state (T2.15 to D63), shared by today's screen (DashboardScreen.tsx) and
// the new look's (D64, features/new-look/library): the live views with the user data, the route
// and the query from the URL hash, what the query shows, the open repository and the route's
// openings, and the page's folder tree. Moved here from DashboardScreen.tsx unchanged.
import { useCallback, useEffect, useMemo } from 'react';
import type { SyncStatusState } from '@/features/corpus/use-sync-status';
import { folderInfoOf, type FolderInfo } from '@/features/folders/folder-context';
import { useFollowUpServices } from '@/features/follow-ups/follow-up-services';
import { isTimedDueFilter } from '@/features/search/due-filter';
import { languageFacets } from '@/features/search/filters';
import {
  EMPTY_USER_DATA,
  buildRepoViews,
  type RepoUserData,
  type RepoView,
} from '@/features/search/repo-view';
import type { RepoQuery } from '@/features/search/query-state';
import { queryRepos } from '@/features/search/search';
import type { ListMode } from '@/features/settings/settings-schema';
import type { SavedMark } from '@/shared/navigation/saved-mark';
import { useLibraryRoute, type LibraryRouteState } from './use-library-route';
import { useLiveRepos, type LiveReposOptions } from './use-live-repos';
import { useOpenRepo } from './use-open-repo';
import { useRepoRoute } from './use-repo-route';

export interface DashboardScreenProps {
  readonly listMode: ListMode;
  readonly onListModeChange: (mode: ListMode) => void;
  readonly sync: SyncStatusState;
  readonly now: number;
  readonly onNavigate: (route: string) => void;
  /** The Phase 3 user data (tags, notes, links, saves) joined into the views; none by default. */
  readonly userData?: RepoUserData;
  /** Whether any live user data exists (the export reminder, T3.13). */
  readonly hasUserData?: boolean;
  /** The user data could not be read (review M4): the library says so. */
  readonly userDataFailed?: boolean;
  /** D63: own forks show their original's tags (settings.v1 `forkTags`); off when left out. */
  readonly forkTags?: boolean;
}

/** While a sync runs, the library reads the table at most this often (review M2). */
export const SYNC_READ_INTERVAL_MS = 1500;

/**
 * Reads the table again when a sync stops, in case liveQuery missed a write (A20), and reads it
 * at most once per interval while a sync writes page after page (review M2). The user data of
 * Phase 3 follows the same rhythm (LibraryRoute).
 */
export function liveOptionsOf(sync: SyncStatusState): LiveReposOptions {
  const { progress } = sync;
  const running = progress?.phase === 'running';
  return {
    refreshKey: progress === null || running ? '' : progress.updatedAt,
    throttleMs: running ? SYNC_READ_INTERVAL_MS : 0,
  };
}

/**
 * The page's folder tree; not ready while the live user data has not been read yet. A failed read
 * keeps the empty placeholder, so it is passed on: the folder routes then say so instead of
 * waiting for a read that does not come (Phase 3 UI review M4).
 */
function usePageFolders(userData: RepoUserData | undefined, failed: boolean): FolderInfo {
  const data = userData ?? EMPTY_USER_DATA;
  const ready = userData === undefined || data !== EMPTY_USER_DATA;
  return useMemo(
    () => folderInfoOf(data.folderTree, ready, failed),
    [data.folderTree, ready, failed],
  );
}

/**
 * What the query picks; the follow-up filter (T5.07) groups at the page's "now" and zone. Only a
 * time group of it reads "now", so the 30-second tick of the page runs the query again only then
 * (review L7).
 */
function useShown(views: readonly RepoView[] | null, query: RepoQuery, now: number) {
  const { timeZone } = useFollowUpServices();
  const clock = isTimedDueFilter(query.filters.due) ? now : null;
  return useMemo(() => {
    const context = clock === null ? { timeZone } : { now: clock, timeZone };
    return views === null ? [] : queryRepos(views, query, context);
  }, [views, query, clock, timeZone]);
}

/**
 * The stored repositories as views with the user data, rebuilt once per change of either.
 * Opening the dashboard asks for an incremental sync (D16).
 */
function useViews(sync: SyncStatusState, userData: RepoUserData, forkTags: boolean) {
  const { start } = sync;
  useEffect(() => {
    start('incremental');
  }, [start]);
  const { repos, failed } = useLiveRepos(liveOptionsOf(sync));
  const views = useMemo(
    () => (repos === null ? null : buildRepoViews(repos, userData, { forkTags })),
    [repos, userData, forkTags],
  );
  return { views, failed };
}

/**
 * The repository route opens its repository once per visit (use-repo-route.ts); with the "just
 * saved" mark of the popup's quick save, the details say so (try-out 2026-11-12). Code review
 * M1: the mark is read once, then taken off the route, so a reload or Back does not repeat it.
 * The key of the route's wait for a repository saved a moment ago is one per visit of such a route.
 */
function useRouteOpen(
  route: LibraryRouteState,
  views: readonly RepoView[] | null,
  openRepo: ReturnType<typeof useOpenRepo>['openRepo'],
) {
  const { saved, visit, page, consumeSaved } = route;
  const open = useCallback(
    (id: number) => {
      openRepo(id, { notice: saved, reveal: true });
      if (saved !== null) {
        consumeSaved();
      }
    },
    [openRepo, saved, consumeSaved],
  );
  const missing = useRepoRoute(page, views, open, visit);
  const waitKey = saved === null || page.kind !== 'repo' ? null : `${page.fullName}?${visit ?? ''}`;
  return { missing, waitKey };
}

/**
 * The openings of a saved repository from the sidebar (code review M2: on its own after the save,
 * without the focus) and from the route's "Save in extension", each with its notice. D63: and the
 * opening of an own fork's original, or of an original's fork, from the details.
 */
function useSavedOpenings(openRepo: ReturnType<typeof useOpenRepo>['openRepo']) {
  const fromSidebar = useCallback(
    (id: number, notice: SavedMark, focus: boolean) => {
      openRepo(id, { notice, focus, reveal: true });
    },
    [openRepo],
  );
  const fromPane = useCallback(
    (id: number, notice: SavedMark) => {
      openRepo(id, { notice, reveal: true });
    },
    [openRepo],
  );
  const fromDetails = useCallback(
    (id: number) => {
      openRepo(id, { reveal: true });
    },
    [openRepo],
  );
  return { fromSidebar, fromPane, fromDetails };
}

/** Everything the library screen reads and does, in one place (see the file comment). */
export function useLibraryScreen(props: DashboardScreenProps) {
  const { sync, now } = props;
  const userData = props.userData ?? EMPTY_USER_DATA;
  const { views, failed } = useViews(sync, userData, props.forkTags ?? false);
  const route = useLibraryRoute();
  const { effective, query, setQuery } = route;
  const shown = useShown(views, effective, now);
  const facets = useMemo(() => languageFacets(views ?? []), [views]);
  const opening = useOpenRepo(views);
  const folderInfo = usePageFolders(props.userData, props.userDataFailed === true);
  const { missing, waitKey } = useRouteOpen(route, views, opening.openRepo);
  const saves = useSavedOpenings(opening.openRepo);
  const pane = {
    ...{ views, shown, facets, query, setQuery, now },
    ...{ listMode: props.listMode, onListModeChange: props.onListModeChange },
    ...{ openId: opening.open?.id ?? null, revealKey: opening.revealKey },
    ...{ onOpen: opening.openRepo, readFailed: failed },
    listsKnown: userData.listsKnown,
    forksKnown: userData.forksKnown,
  };
  return { userData, views, route, opening, folderInfo, missing, waitKey, saves, pane };
}

export type LibraryScreen = ReturnType<typeof useLibraryScreen>;
