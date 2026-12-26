// The main column of the library (Main.dc.html): the head, the filter bar, the search, sort and
// view controls, then the grid, the compact list or an empty state. Phase 6 puts the bulk area
// (select all, the bulk bar) between the controls and the grid, over the selection it keeps.
import { useState, type ReactElement, type ReactNode } from 'react';
import { BulkArea } from '@/features/bulk/BulkArea';
import type { GridSelection } from '@/features/bulk/grid-selection';
import { useBulkSelection } from '@/features/bulk/use-bulk-selection';
import type { LanguageFacet } from '@/features/search/filters';
import { DEFAULT_QUERY, isDefaultQuery, type RepoQuery } from '@/features/search/query-state';
import type { RepoView } from '@/features/search/repo-view';
import type { ListMode } from '@/features/settings/settings-schema';
import { useT } from '@/shared/i18n/use-t';
import { EmptyState } from './EmptyState';
import { FilterBar } from './FilterBar';
import { LibraryHead } from './LibraryHead';
import { scopeOf } from './library-scopes';
import { RepoGrid } from './RepoGrid';
import { SearchBox } from './SearchBox';
import { SortMenu } from './SortMenu';
import type { SetQueryOptions } from './use-hash-state';
import { ViewModeToggle } from './ViewModeToggle';

export interface LibraryPaneProps {
  /** Every repository as a view, or null while loading. */
  readonly views: readonly RepoView[] | null;
  /** The views the query picks, in its order. */
  readonly shown: readonly RepoView[];
  readonly facets: readonly LanguageFacet[];
  readonly query: RepoQuery;
  readonly setQuery: (query: RepoQuery, options?: SetQueryOptions) => void;
  readonly listMode: ListMode;
  readonly onListModeChange: (mode: ListMode) => void;
  readonly openId: number | null;
  /** A new number for each opening from elsewhere, which brings its card into view (L1). */
  readonly revealKey?: number | null;
  readonly onOpen: (id: number) => void;
  readonly now: number;
  readonly banner: ReactNode;
  /** The stored repositories could not be read (review L11). */
  readonly readFailed?: boolean;
  /** Phase 4: the head of a folder, an owner or the unsorted view, instead of the library's. */
  readonly head?: ReactNode;
  /** Whether a Lists snapshot exists, for the 'not in any list' filter (Phase 4 review M6). */
  readonly listsKnown?: boolean;
  /** Round 3: whether any fork status is known, for the 'forks behind' filter. */
  readonly forksKnown?: boolean;
  /**
   * What the route adds to the query (Phase 4 review L7: the folder id), so a switch to another
   * folder resets the grid and announces its results like a change of the query.
   */
  readonly viewKey?: string;
}

/**
 * Review M4: the number of results, announced after a search, filter or sort changes, and kept
 * while a sync adds repositories under the same query (that would speak for every page).
 */
export function useResultAnnouncement(key: string, count: number | null): string {
  const { t } = useT();
  const [announced, setAnnounced] = useState({ key, text: '' });
  if (announced.key !== key) {
    setAnnounced({ key, text: count === null ? '' : t('repos.shown', { count }) });
  }
  return announced.text;
}

/** The key of what the list shows: the query, and the route's part of it. */
export function viewKeyOf(props: LibraryPaneProps): string {
  return JSON.stringify([props.viewKey ?? '', props.query]);
}

interface ResultsProps extends LibraryPaneProps {
  readonly onClear: () => void;
  readonly selection: GridSelection;
}

function Results({ onClear, selection, ...props }: ResultsProps) {
  const { views, shown } = props;
  if (props.readFailed === true) {
    return <EmptyState kind="error" onClear={onClear} />;
  }
  if (views === null) {
    return <EmptyState kind="loading" onClear={onClear} />;
  }
  if (views.length === 0 || shown.length === 0) {
    return <EmptyState kind={views.length === 0 ? 'none' : 'no-results'} onClear={onClear} />;
  }
  return (
    <RepoGrid
      repos={shown}
      mode={props.listMode}
      currentId={props.openId}
      revealKey={props.revealKey ?? null}
      onOpen={props.onOpen}
      now={props.now}
      resetKey={viewKeyOf(props)}
      selection={selection}
    />
  );
}

export function LibraryPane(props: LibraryPaneProps): ReactElement {
  const { query, setQuery } = props;
  // Clearing remounts the search field, which drops text typed but not yet reported (review M1).
  const [searchKey, setSearchKey] = useState(0);
  const clear = () => {
    setSearchKey((key) => key + 1);
    setQuery(DEFAULT_QUERY);
  };
  const announcement = useResultAnnouncement(
    viewKeyOf(props),
    props.views === null ? null : props.shown.length,
  );
  const bulk = useBulkSelection(props.shown, props.viewKey);
  return (
    <section className="flex min-w-0 flex-[999_1_520px] flex-col gap-[22px] px-[clamp(16px,3vw,32px)] pt-7 pb-12">
      {props.banner}
      {props.head ?? <LibraryHead scope={scopeOf(query.filters)} count={props.shown.length} />}
      <p role="status" className="sr-only">
        {announcement}
      </p>
      <FilterBar
        {...{ listsKnown: props.listsKnown === true, forksKnown: props.forksKnown === true }}
        filters={query.filters}
        languages={props.facets}
        canClear={!isDefaultQuery(query)}
        onChange={(filters) => {
          setQuery({ ...query, filters });
        }}
        onClear={clear}
      />
      <div className="flex flex-wrap items-stretch gap-2.5">
        <SearchBox
          key={searchKey}
          value={query.text}
          onChange={(text) => {
            setQuery({ ...query, text }, { replace: true });
          }}
        />
        <SortMenu
          sort={query.sort}
          onChange={(sort) => {
            setQuery({ ...query, sort });
          }}
        />
        <ViewModeToggle mode={props.listMode} onChange={props.onListModeChange} />
      </div>
      <BulkArea bulk={bulk} shown={props.shown} now={props.now} />
      <Results {...props} onClear={clear} selection={bulk.grid} />
    </section>
  );
}
