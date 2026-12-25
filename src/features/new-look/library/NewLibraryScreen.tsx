// D64 (S01, S03): the library in the new look. The screen's state is today's (use-library-screen.ts),
// so every view, filter, opening and route works as it does today; only the drawing is new: the
// sidebar, the head, the filter bar, the poster grid and the details sheet. The compact list, the
// bulk bar, the banners, the empty states and the heads of a folder, an owner, a tag and the
// unsorted view are today's parts in the bridge (.rn-bridge), which gives them the new look's
// colours. The cover gradients are drawn once for the page (CoverDefs).
import { useRef, useState, type ReactElement, type ReactNode } from 'react';
import { BulkArea } from '@/features/bulk/BulkArea';
import { useBulkSelection, type BulkSelection } from '@/features/bulk/use-bulk-selection';
import { FolderInfoProvider } from '@/features/folders/folder-context';
import { UNSORTED_ROUTE } from '@/features/folders/folder-routes';
import { FolderView } from '@/features/folders/FolderView';
import { DEFAULT_QUERY, isDefaultQuery } from '@/features/search/query-state';
import { Banners, headOf } from '@/features/dashboard-ui/DashboardScreen';
import { EmptyState } from '@/features/dashboard-ui/EmptyState';
import { INDEX_CARD_LAYOUT, type CardLayout } from '@/features/dashboard-ui/grid-layout';
import { scopeOf } from '@/features/dashboard-ui/library-scopes';
import { useResultAnnouncement, viewKeyOf } from '@/features/dashboard-ui/LibraryPane';
import { RepoGrid } from '@/features/dashboard-ui/RepoGrid';
import { SidePane } from '@/features/dashboard-ui/SidePane';
import {
  useLibraryScreen,
  type DashboardScreenProps,
  type LibraryScreen,
} from '@/features/dashboard-ui/use-library-screen';
import { CoverDefs } from '../covers/CoverDefs';
import type { LookMenuProps } from './LookMenu';
import { NewFilterBar } from './NewFilterBar';
import { NewLibraryHead } from './NewLibraryHead';
import { NewRepoSheet } from './NewRepoSheet';
import { NewSidebar } from './NewSidebar';
import { renderPosterCard } from './PosterCard';
import { useSearchShortcut } from './use-search-shortcut';

/**
 * The poster cards: a fixed height for the virtual rows (NFR-04), the design's 348px (card.css),
 * three across at 1280px and two beside the open details.
 */
export const POSTER_LAYOUT: CardLayout = {
  ...INDEX_CARD_LAYOUT,
  height: 348,
  gap: 20,
  minWidth: 280,
};

export interface NewLibraryScreenProps extends DashboardScreenProps {
  readonly menu: LookMenuProps;
}

interface ColumnProps {
  readonly screen: LibraryScreen;
  readonly banner: ReactNode;
  readonly onClear: () => void;
  /** The details are open beside the grid. */
  readonly compact: boolean;
  /** A folder's head (today's, in the bridge), and the folder the view adds to the query. */
  readonly head?: ReactNode;
  readonly viewKey?: string;
}

type EmptyKind = 'error' | 'loading' | 'none' | 'no-results';

function emptyKindOf(pane: LibraryScreen['pane']): EmptyKind | null {
  if (pane.readFailed) {
    return 'error';
  }
  if (pane.views === null) {
    return 'loading';
  }
  if (pane.views.length === 0) {
    return 'none';
  }
  return pane.shown.length === 0 ? 'no-results' : null;
}

function Results(props: {
  readonly pane: LibraryScreen['pane'];
  readonly resetKey: string;
  readonly onClear: () => void;
  readonly bulk: BulkSelection;
}): ReactElement {
  const { pane } = props;
  const kind = emptyKindOf(pane);
  if (kind !== null) {
    return (
      <div className="rn-bridge rn-main-bridge">
        <EmptyState kind={kind} onClear={props.onClear} />
      </div>
    );
  }
  const grid = {
    repos: pane.shown,
    currentId: pane.openId,
    revealKey: pane.revealKey,
    onOpen: pane.onOpen,
    now: pane.now,
    resetKey: props.resetKey,
    selection: props.bulk.grid,
  };
  return pane.listMode === 'cards' ? (
    <div className="rn-grid">
      <RepoGrid {...grid} mode="cards" layout={POSTER_LAYOUT} renderCard={renderPosterCard} />
    </div>
  ) : (
    <div className="rn-bridge rn-main-bridge">
      <RepoGrid {...grid} mode="compact" />
    </div>
  );
}

/** The filter bar over the results, wired to the screen's query and its "Save a repo" opening. */
function ColumnBar(props: {
  readonly screen: LibraryScreen;
  readonly onClear: () => void;
  readonly compact: boolean;
  readonly bulk: BulkSelection;
}): ReactElement {
  const { pane, saves } = props.screen;
  return (
    <NewFilterBar
      filters={pane.query.filters}
      languages={pane.facets}
      canClear={!isDefaultQuery(pane.query)}
      onChange={(filters) => {
        pane.setQuery({ ...pane.query, filters });
      }}
      onClear={props.onClear}
      listsKnown={pane.listsKnown}
      forksKnown={pane.forksKnown}
      query={pane.query}
      onSortChange={(sort) => {
        pane.setQuery({ ...pane.query, sort });
      }}
      listMode={pane.listMode}
      onListModeChange={pane.onListModeChange}
      add={{ onShow: saves.fromSidebar, openId: pane.openId }}
      compact={props.compact}
      bulk={pane.shown.length === 0 ? null : props.bulk}
    />
  );
}

function LibraryColumn(props: ColumnProps): ReactElement {
  const { screen, onClear, compact } = props;
  const { pane, route } = screen;
  const keyed = props.viewKey === undefined ? {} : { viewKey: props.viewKey };
  const viewKey = viewKeyOf({ ...pane, banner: null, ...keyed });
  const bulk = useBulkSelection(pane.shown, props.viewKey);
  const count = pane.views === null ? null : pane.shown.length;
  const announcement = useResultAnnouncement(viewKey, count);
  const special = props.head ?? headOf(route, pane.shown.length, pane.views);
  return (
    <>
      <div className="rn-bridge rn-main-bridge rn-banners">{props.banner}</div>
      {special === undefined ? (
        <NewLibraryHead
          scope={scopeOf(pane.query.filters)}
          shown={pane.shown}
          now={pane.now}
          userDataKnown={screen.folderInfo.ready && !screen.folderInfo.failed}
          onStartTriage={() => {
            route.navigate(UNSORTED_ROUTE);
          }}
          compact={compact}
        />
      ) : (
        <div className="rn-bridge rn-main-bridge rn-special-head">{special}</div>
      )}
      <p role="status" className="sr-only">
        {announcement}
      </p>
      <ColumnBar screen={screen} onClear={onClear} compact={compact} bulk={bulk} />
      <div className="rn-bridge rn-main-bridge rn-bulk">
        <BulkArea bulk={bulk} shown={pane.shown} now={pane.now} variant="new" />
      </div>
      <Results pane={pane} resetKey={viewKey} onClear={onClear} bulk={bulk} />
    </>
  );
}

/** The details of the open repository, or today's notice for one the route asks for. */
function Sheet({
  screen,
  props,
}: {
  readonly screen: LibraryScreen;
  readonly props: NewLibraryScreenProps;
}) {
  const { open, notice, focus, close } = screen.opening;
  if (open === null) {
    return screen.missing === null ? null : (
      <div className="rn-sheet rn-sheet-plain rn-bridge">
        <SidePane
          {...{ open: null, notice: null, focus, missing: screen.missing }}
          {...{ waitKey: screen.waitKey, now: props.now, onClose: close }}
          onOpen={screen.saves.fromPane}
        />
      </div>
    );
  }
  return (
    <NewRepoSheet
      repo={open}
      now={props.now}
      notice={notice}
      focus={focus}
      onClose={close}
      onOpenRepo={screen.saves.fromDetails}
      forkTags={props.forkTags ?? false}
    />
  );
}

export function NewLibraryScreen(props: NewLibraryScreenProps): ReactElement {
  const screen = useLibraryScreen(props);
  const { route, pane } = screen;
  const { open, listArea } = screen.opening;
  const searchRef = useRef<HTMLInputElement>(null);
  useSearchShortcut(searchRef);
  // Clearing remounts the search field, which drops text typed but not yet reported (review M1).
  const [searchKey, setSearchKey] = useState(0);
  const clear = (): void => {
    setSearchKey((key) => key + 1);
    pane.setQuery(DEFAULT_QUERY);
  };
  const sheet = open !== null || screen.missing !== null;
  const column = { screen, banner: <Banners {...props} />, onClear: clear, compact: sheet };
  return (
    <FolderInfoProvider value={screen.folderInfo}>
      <CoverDefs />
      <div className={sheet ? 'rn-app rn-app-sheet' : 'rn-app'}>
        <NewSidebar
          {...{ route, views: screen.views, now: props.now, sync: props.sync, menu: props.menu }}
          searchRef={searchRef}
          searchKey={searchKey}
          onNavigate={props.onNavigate}
        />
        <main ref={listArea} className="rn-main">
          {route.page.kind === 'folder' ? (
            <FolderView
              {...pane}
              banner={column.banner}
              folderId={route.page.id}
              onNavigate={route.navigate}
              renderPane={(folder) => (
                <LibraryColumn {...column} head={folder.head} viewKey={folder.viewKey ?? ''} />
              )}
            />
          ) : (
            <LibraryColumn {...column} />
          )}
        </main>
        <Sheet screen={screen} props={props} />
      </div>
    </FolderInfoProvider>
  );
}
