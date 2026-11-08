// T2.15: the library route. The repositories come live from IndexedDB, become RepoViews once per
// change, and the query from the URL hash (search, filters, sort) picks and orders what the grid
// shows (FR-09, NFR-04). Opening the dashboard asks for an incremental sync (D16).
import { useCallback, useEffect, useMemo, useRef, useState, type ReactElement } from 'react';
import { TokenInvalidBanner } from '@/features/auth/TokenInvalidBanner';
import type { SyncStatusState } from '@/features/corpus/use-sync-status';
import { ExportReminder } from '@/features/export-import/ExportReminder';
import { AddRepoByName } from '@/features/saved/AddRepoByName';
import { languageFacets } from '@/features/search/filters';
import {
  EMPTY_USER_DATA,
  buildRepoViews,
  type RepoUserData,
  type RepoView,
} from '@/features/search/repo-view';
import { queryRepos } from '@/features/search/search';
import type { ListMode } from '@/features/settings/settings-schema';
import { useT } from '@/shared/i18n/use-t';
import { LibraryNav } from './LibraryNav';
import { LibraryPane } from './LibraryPane';
import { scopeCounts, scopeOf, withScope } from './library-scopes';
import { RepoDetails } from './RepoDetails';
import { TAB_ORDER_ITEM } from './use-grid-navigation';
import { useHashState } from './use-hash-state';
import { useLiveRepos, type LiveReposOptions } from './use-live-repos';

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

/** The repo open in the details pane; closing it gives the focus back to the list (review M3). */
function useOpenRepo(views: readonly RepoView[] | null) {
  const [openId, setOpenId] = useState<number | null>(null);
  const listArea = useRef<HTMLElement>(null);
  const open = openId === null ? null : (views?.find((view) => view.id === openId) ?? null);
  const close = useCallback(() => {
    listArea.current?.querySelector<HTMLElement>(TAB_ORDER_ITEM)?.focus();
    setOpenId(null);
  }, []);
  return { open, setOpenId, close, listArea };
}

/** The banners above the library: a refused token (review L7: straight to the token step), the
 * export reminder (T3.13) and a user data read that failed (Phase 3 UI review M4). */
function Banners(props: DashboardScreenProps): ReactElement {
  const { sync, now, onNavigate } = props;
  const { t } = useT();
  return (
    <>
      {props.userDataFailed === true ? (
        <p role="alert" className="border-2 border-frame p-4 font-bold text-danger">
          {t('errors.userData.read')}
        </p>
      ) : null}
      {sync.authFailed ? (
        <TokenInvalidBanner
          onReconnect={() => {
            onNavigate('/onboarding/token');
          }}
        />
      ) : null}
      <ExportReminder hasUserData={props.hasUserData ?? false} now={now} />
    </>
  );
}

export function DashboardScreen(props: DashboardScreenProps): ReactElement {
  const { sync, now } = props;
  const { start } = sync;
  const { repos, failed } = useLiveRepos(liveOptionsOf(sync));
  const userData = props.userData ?? EMPTY_USER_DATA;
  const views = useMemo(
    () => (repos === null ? null : buildRepoViews(repos, userData)),
    [repos, userData],
  );
  const { query, setQuery } = useHashState();
  const shown = useMemo(() => (views === null ? [] : queryRepos(views, query)), [views, query]);
  const counts = useMemo(() => scopeCounts(views ?? []), [views]);
  const facets = useMemo(() => languageFacets(views ?? []), [views]);
  const { open, setOpenId, close, listArea } = useOpenRepo(views);

  useEffect(() => {
    start('incremental');
  }, [start]);

  return (
    <div className="flex flex-auto flex-wrap items-stretch">
      <LibraryNav
        current={scopeOf(query.filters)}
        counts={counts}
        onSelect={(scope) => {
          setQuery({ ...query, filters: withScope(query.filters, scope) });
        }}
      >
        <AddRepoByName onShow={setOpenId} />
      </LibraryNav>
      <main ref={listArea} className="flex min-w-0 flex-[999_1_560px] items-stretch">
        <LibraryPane
          {...{ views, shown, facets, query, setQuery, now }}
          listMode={props.listMode}
          onListModeChange={props.onListModeChange}
          openId={open?.id ?? null}
          onOpen={setOpenId}
          readFailed={failed}
          banner={<Banners {...props} />}
        />
        {open === null ? null : <RepoDetails repo={open} now={now} onClose={close} />}
      </main>
    </div>
  );
}
