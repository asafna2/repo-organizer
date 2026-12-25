// T2.15: the library route. The repositories come live from IndexedDB, become RepoViews once per
// change, and the query from the URL hash (search, filters, sort) picks and orders what the grid
// shows (FR-09, NFR-04). Opening the dashboard asks for an incremental sync (D16). Phase 4 adds
// the folder route, the unsorted view and the folder parts of the sidebar (use-library-route.ts),
// with the page's folder tree in one context (folders/folder-context.tsx). Phase 5 adds the
// follow-up view at `#/due`, its sidebar entry and the follow-up filter's "now" (T5.07). D63: the
// views follow the fork tags setting, so an open library changes at once when it is switched.
import { useCallback, useEffect, useMemo, type ReactElement, type ReactNode } from 'react';
import type { SyncStatusState } from '@/features/corpus/use-sync-status';
import { ExportReminder } from '@/features/export-import/ExportReminder';
import {
  FolderInfoProvider,
  folderInfoOf,
  type FolderInfo,
} from '@/features/folders/folder-context';
import { UNSORTED_ROUTE } from '@/features/folders/folder-routes';
import { FolderSidebar } from '@/features/folders/FolderSidebar';
import { FolderView } from '@/features/folders/FolderView';
import { UnsortedHead } from '@/features/folders/UnsortedHead';
import { UnsortedQueue } from '@/features/folders/UnsortedQueue';
import { DueNavEntry } from '@/features/follow-ups/DueNavEntry';
import { DueView } from '@/features/follow-ups/DueView';
import { useFollowUpServices } from '@/features/follow-ups/follow-up-services';
import { gistBackupWorksOf, useGistStatus } from '@/features/gist-ui/use-gist-status';
import { OwnerHead } from '@/features/owners/OwnerHead';
import { BackupAlerts } from '@/features/restore/BackupAlerts';
import { AddRepoByName } from '@/features/saved/AddRepoByName';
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
import { TagHead } from '@/features/tags/TagHead';
import { TagsSection } from '@/features/tags/TagsSection';
import type { FollowUp } from '@/shared/db/types';
import { useT } from '@/shared/i18n/use-t';
import type { SavedMark } from '@/shared/navigation/saved-mark';
import { LibraryNav } from './LibraryNav';
import { LibraryPane, type LibraryPaneProps } from './LibraryPane';
import { scopeCounts } from './library-scopes';
import { SidePane } from './SidePane';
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

/** The banners above the library: a refused token and a backup at risk (D62, renewing the token
 * or turning the backup on), the export reminder (T3.13, quiet while the Gist sync keeps the data,
 * review F7) and a user data read that failed (Phase 3 UI review M4). They share the Gist state. */
function Banners(props: DashboardScreenProps): ReactElement {
  const { sync, now, onNavigate } = props;
  const { t } = useT();
  const gist = useGistStatus();
  return (
    <>
      {props.userDataFailed === true ? (
        <p role="alert" className="border-2 border-frame p-4 font-bold text-danger">
          {t('errors.userData.read')}
        </p>
      ) : null}
      <BackupAlerts sync={sync} gist={gist} now={now} onNavigate={onNavigate} />
      <ExportReminder
        hasUserData={props.hasUserData ?? false}
        gistBackupWorks={gistBackupWorksOf(gist)}
        now={now}
      />
    </>
  );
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
 * The head of the library's main column for the view in the hash; undefined: the library's. The
 * try-out of 2026-11-08 adds the head of one tag (the sidebar's tags).
 */
function headOf(
  route: LibraryRouteState,
  count: number,
  views: readonly RepoView[] | null,
): ReactNode {
  const { owner, unsorted, tags } = route.query.filters;
  if (owner !== null) {
    return <OwnerHead login={owner} count={count} />;
  }
  if (unsorted) {
    const start = (): void => {
      route.navigate(UNSORTED_ROUTE);
    };
    return <UnsortedHead count={count} onStartTriage={start} />;
  }
  const [tag] = tags;
  return tags.length === 1 && tag !== undefined ? (
    <TagHead tagId={tag} views={views} count={count} />
  ) : undefined;
}

/**
 * The main column: a folder (`#/folders/:id`), the follow-up view (`#/due`, T5.07; it waits for
 * the user data like the triage queue), or the library with the head of its view.
 */
function MainColumn(props: {
  readonly route: LibraryRouteState;
  readonly pane: Omit<LibraryPaneProps, 'head'>;
  readonly followUps: ReadonlyMap<number, FollowUp>;
  readonly folderInfo: FolderInfo;
}): ReactElement {
  const { route, pane, folderInfo } = props;
  if (route.page.kind === 'folder') {
    return <FolderView {...pane} folderId={route.page.id} onNavigate={route.navigate} />;
  }
  if (route.page.kind === 'due') {
    const ready = folderInfo.ready && !folderInfo.failed;
    return (
      <DueView
        {...{ followUps: props.followUps, now: pane.now, openId: pane.openId, onOpen: pane.onOpen }}
        views={ready ? pane.views : null}
        userDataFailed={folderInfo.failed}
      />
    );
  }
  return <LibraryPane {...pane} head={headOf(route, pane.shown.length, pane.views)} />;
}

function Sidebar(props: {
  readonly route: LibraryRouteState;
  readonly views: readonly RepoView[] | null;
  readonly now: number;
  readonly onShowRepo: (id: number, notice: SavedMark, focus: boolean) => void;
  /** The repository open in the details: a sidebar save does not replace one opened meanwhile. */
  readonly openId: number | null;
}): ReactElement {
  const { route, views } = props;
  const counts = useMemo(() => scopeCounts(views ?? []), [views]);
  const dueEntry = (
    <DueNavEntry
      views={views}
      now={props.now}
      pressed={route.page.kind === 'due'}
      onShow={route.showDue}
    />
  );
  return (
    <LibraryNav current={route.scope} counts={counts} onSelect={route.selectScope}>
      <FolderSidebar
        views={views}
        currentFolderId={route.page.kind === 'folder' ? route.page.id : null}
        filters={route.query.filters}
        onOpenFolder={route.openFolder}
        onShowUnsorted={route.showUnsorted}
        onSelectOwner={route.selectOwner}
        dueEntry={dueEntry}
      />
      <TagsSection
        views={views}
        current={route.page.kind === 'library' ? route.query.filters.tags : []}
        onSelect={route.selectTag}
        onClear={route.clearTags}
      />
      <AddRepoByName onShow={props.onShowRepo} openId={props.openId} />
    </LibraryNav>
  );
}

/** The triage queue (`#/unsorted`, T4.08) with the page's folder tree. */
function TriageRoute(props: {
  readonly folderInfo: FolderInfo;
  readonly views: readonly RepoView[] | null;
  readonly now: number;
  readonly onBack: () => void;
}): ReactElement {
  const { folderInfo } = props;
  return (
    <FolderInfoProvider value={folderInfo}>
      {/* The queue waits for the user data: before it, every repository looks unsorted. A failed
          read never comes, so the queue says so instead. */}
      <UnsortedQueue
        views={folderInfo.ready && !folderInfo.failed ? props.views : null}
        userDataFailed={folderInfo.failed}
        now={props.now}
        onBack={props.onBack}
      />
    </FolderInfoProvider>
  );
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

export function DashboardScreen(props: DashboardScreenProps): ReactElement {
  const { sync, now } = props;
  const userData = props.userData ?? EMPTY_USER_DATA;
  const { views, failed } = useViews(sync, userData, props.forkTags ?? false);
  const route = useLibraryRoute();
  const { effective, query, setQuery } = route;
  const shown = useShown(views, effective, now);
  const facets = useMemo(() => languageFacets(views ?? []), [views]);
  const { open, notice, focus, revealKey, openRepo, close, listArea } = useOpenRepo(views);
  const folderInfo = usePageFolders(props.userData, props.userDataFailed === true);
  const { missing, waitKey } = useRouteOpen(route, views, openRepo);
  const saves = useSavedOpenings(openRepo);

  if (route.page.kind === 'triage') {
    const back = (): void => {
      route.navigate('/');
    };
    return <TriageRoute folderInfo={folderInfo} views={views} now={now} onBack={back} />;
  }
  const pane = {
    ...{ views, shown, facets, query, setQuery, now },
    ...{ listMode: props.listMode, onListModeChange: props.onListModeChange },
    ...{ openId: open?.id ?? null, revealKey, onOpen: openRepo, readFailed: failed },
    listsKnown: userData.listsKnown,
    forksKnown: userData.forksKnown,
    banner: <Banners {...props} />,
  };
  return (
    <FolderInfoProvider value={folderInfo}>
      <div className="flex flex-auto flex-wrap items-stretch">
        <Sidebar {...{ route, views, now, openId: pane.openId }} onShowRepo={saves.fromSidebar} />
        <main ref={listArea} className="flex min-w-0 flex-[999_1_560px] items-stretch">
          <MainColumn
            route={route}
            pane={pane}
            followUps={userData.followUpsByRepo}
            folderInfo={folderInfo}
          />
          <SidePane
            {...{ open, notice, focus, missing, waitKey, now, onClose: close }}
            onOpen={saves.fromPane}
            onOpenRepo={saves.fromDetails}
            forkTags={props.forkTags ?? false}
          />
        </main>
      </div>
    </FolderInfoProvider>
  );
}
