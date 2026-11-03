// T2.15: the library route. The repositories come live from IndexedDB, become RepoViews once per
// change, and the query from the URL hash (search, filters, sort) picks and orders what the grid
// shows (FR-09, NFR-04). Opening the dashboard asks for an incremental sync (D16).
import { useCallback, useEffect, useMemo, useRef, useState, type ReactElement } from 'react';
import { TokenInvalidBanner } from '@/features/auth/TokenInvalidBanner';
import type { SyncStatusState } from '@/features/corpus/use-sync-status';
import { languageFacets } from '@/features/search/filters';
import { buildRepoViews, type RepoView } from '@/features/search/repo-view';
import { queryRepos } from '@/features/search/search';
import type { ListMode } from '@/features/settings/settings-schema';
import { LibraryNav } from './LibraryNav';
import { LibraryPane } from './LibraryPane';
import { scopeCounts, scopeOf, withScope } from './library-scopes';
import { RepoDetails } from './RepoDetails';
import { TAB_ORDER_ITEM } from './use-grid-navigation';
import { useHashState } from './use-hash-state';
import { useLiveRepos } from './use-live-repos';

export interface DashboardScreenProps {
  readonly listMode: ListMode;
  readonly onListModeChange: (mode: ListMode) => void;
  readonly sync: SyncStatusState;
  readonly now: number;
  readonly onNavigate: (route: string) => void;
}

/** Reads the table again when a sync stops, in case liveQuery missed a write (A20). */
function refreshKeyOf(sync: SyncStatusState): string {
  const { progress } = sync;
  return progress === null || progress.phase === 'running' ? '' : progress.updatedAt;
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

export function DashboardScreen(props: DashboardScreenProps): ReactElement {
  const { sync, now, onNavigate } = props;
  const { start } = sync;
  const { repos } = useLiveRepos({ refreshKey: refreshKeyOf(sync) });
  const views = useMemo(() => (repos === null ? null : buildRepoViews(repos)), [repos]);
  const { query, setQuery } = useHashState();
  const shown = useMemo(() => (views === null ? [] : queryRepos(views, query)), [views, query]);
  const counts = useMemo(() => scopeCounts(views ?? []), [views]);
  const facets = useMemo(() => languageFacets(views ?? []), [views]);
  const { open, setOpenId, close, listArea } = useOpenRepo(views);

  useEffect(() => {
    start('incremental');
  }, [start]);

  const reconnect = () => {
    onNavigate('/onboarding');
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
      <main ref={listArea} className="flex min-w-0 flex-[999_1_560px] items-stretch">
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
