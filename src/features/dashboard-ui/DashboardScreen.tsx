// T2.15: the library route. The repositories come live from IndexedDB, become RepoViews once per
// change, and the query from the URL hash (search, filters, sort) picks and orders what the grid
// shows (FR-09, NFR-04). Opening the dashboard asks for an incremental sync (D16).
import { useEffect, useMemo, useState, type ReactElement } from 'react';
import { TokenInvalidBanner } from '@/features/auth/TokenInvalidBanner';
import type { SyncStatusState } from '@/features/corpus/use-sync-status';
import { languageFacets } from '@/features/search/filters';
import {
  EMPTY_USER_DATA,
  buildRepoViews,
  type RepoUserData,
  type RepoView,
} from '@/features/search/repo-view';
import { queryRepos } from '@/features/search/search';
import type { ListMode } from '@/features/settings/settings-schema';
import { LibraryNav } from './LibraryNav';
import { LibraryPane } from './LibraryPane';
import { scopeCounts, scopeOf, withScope } from './library-scopes';
import { RepoDetails } from './RepoDetails';
import { useHashState } from './use-hash-state';
import { useLiveRepos } from './use-live-repos';

export interface DashboardScreenProps {
  readonly listMode: ListMode;
  readonly onListModeChange: (mode: ListMode) => void;
  readonly sync: SyncStatusState;
  readonly now: number;
  readonly onNavigate: (route: string) => void;
  /** The Phase 3 user data (tags, notes, links, saves) joined into the views; none by default. */
  readonly userData?: RepoUserData;
}

/** Reads the table again when a sync stops, in case liveQuery missed a write (A20). */
function refreshKeyOf(sync: SyncStatusState): string {
  const { progress } = sync;
  return progress === null || progress.phase === 'running' ? '' : progress.updatedAt;
}

function useOpenRepo(views: readonly RepoView[] | null) {
  const [openId, setOpenId] = useState<number | null>(null);
  const open = openId === null ? null : (views?.find((view) => view.id === openId) ?? null);
  return { open, setOpenId };
}

export function DashboardScreen(props: DashboardScreenProps): ReactElement {
  const { sync, now, onNavigate } = props;
  const { start } = sync;
  const repos = useLiveRepos(refreshKeyOf(sync));
  const userData = props.userData ?? EMPTY_USER_DATA;
  const views = useMemo(
    () => (repos === null ? null : buildRepoViews(repos, userData)),
    [repos, userData],
  );
  const { query, setQuery } = useHashState();
  const shown = useMemo(() => (views === null ? [] : queryRepos(views, query)), [views, query]);
  const counts = useMemo(() => scopeCounts(views ?? []), [views]);
  const facets = useMemo(() => languageFacets(views ?? []), [views]);
  const { open, setOpenId } = useOpenRepo(views);

  useEffect(() => {
    start('incremental');
  }, [start]);

  const reconnect = () => {
    onNavigate('/onboarding');
  };
  const close = () => {
    setOpenId(null);
  };

  return (
    <div className="flex flex-auto flex-wrap items-stretch">
      <LibraryNav
        current={scopeOf(query.filters)}
        counts={counts}
        onSelect={(scope) => {
          setQuery({ ...query, filters: withScope(query.filters, scope) });
        }}
      />
      <main className="flex min-w-0 flex-[999_1_560px] flex-wrap items-stretch">
        <LibraryPane
          {...{ views, shown, facets, query, setQuery, now }}
          listMode={props.listMode}
          onListModeChange={props.onListModeChange}
          openId={open?.id ?? null}
          onOpen={setOpenId}
          banner={sync.authFailed ? <TokenInvalidBanner onReconnect={reconnect} /> : null}
        />
        {open === null ? null : <RepoDetails repo={open} now={now} onClose={close} />}
      </main>
    </div>
  );
}
