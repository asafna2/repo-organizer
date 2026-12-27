// T2.15: the library route. The repositories come live from IndexedDB, become RepoViews once per
// change, and the query from the URL hash (search, filters, sort) picks and orders what the grid
// shows (FR-09, NFR-04). Opening the dashboard asks for an incremental sync (D16). Phase 4 adds
// the folder route, the unsorted view and the folder parts of the sidebar (use-library-route.ts),
// with the page's folder tree in one context (folders/folder-context.tsx). Phase 5 adds the
// follow-up view at `#/due`, its sidebar entry and the follow-up filter's "now" (T5.07). D63: the
// views follow the fork tags setting, so an open library changes at once when it is switched.
// D64: the screen's state lives in use-library-screen.ts, which the new look shares; review B:
// the new look draws today's screen from the same state (LookScreen.tsx).
import { useMemo, type ReactElement, type ReactNode } from 'react';
import { ExportReminder } from '@/features/export-import/ExportReminder';
import { FolderInfoProvider, type FolderInfo } from '@/features/folders/folder-context';
import { UNSORTED_ROUTE } from '@/features/folders/folder-routes';
import { FolderSidebar } from '@/features/folders/FolderSidebar';
import { FolderView } from '@/features/folders/FolderView';
import { UnsortedHead } from '@/features/folders/UnsortedHead';
import { UnsortedQueue } from '@/features/folders/UnsortedQueue';
import { DueNavEntry } from '@/features/follow-ups/DueNavEntry';
import { DueView } from '@/features/follow-ups/DueView';
import { gistBackupWorksOf, useGistStatus } from '@/features/gist-ui/use-gist-status';
import { OwnerHead } from '@/features/owners/OwnerHead';
import { BackupAlerts } from '@/features/restore/BackupAlerts';
import { AddRepoByName } from '@/features/saved/AddRepoByName';
import type { RepoView } from '@/features/search/repo-view';
import { TagHead } from '@/features/tags/TagHead';
import { TagsSection } from '@/features/tags/TagsSection';
import type { FollowUp } from '@/shared/db/types';
import { useT } from '@/shared/i18n/use-t';
import type { SavedMark } from '@/shared/navigation/saved-mark';
import { LibraryNav } from './LibraryNav';
import { LibraryPane, type LibraryPaneProps } from './LibraryPane';
import { scopeCounts } from './library-scopes';
import { SidePane } from './SidePane';
import type { LibraryRouteState } from './use-library-route';
import {
  useLibraryScreen,
  type DashboardScreenProps,
  type LibraryScreen,
} from './use-library-screen';

/** The banners above the library: a refused token and a backup at risk (D62, renewing the token
 * or turning the backup on), the export reminder (T3.13, quiet while the Gist sync keeps the data,
 * review F7; the new look's card, review H) and a user data read that failed (Phase 3 UI review
 * M4). They share the Gist state. */
export function Banners(props: DashboardScreenProps & { readonly variant?: 'new' }): ReactElement {
  const { sync, now, onNavigate, variant } = props;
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
        {...(variant === undefined ? {} : { variant })}
      />
    </>
  );
}

/**
 * The head of the library's main column for the view in the hash; undefined: the library's. The
 * try-out of 2026-11-08 adds the head of one tag (the sidebar's tags), which renames it (round 29).
 */
export function headOf(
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
  // Round 29: after a merge or a revived record, the view shows that tag in place of the old one.
  const showTag = (id: string): void => {
    const { query } = route;
    route.setQuery({ ...query, filters: { ...query.filters, tags: [id] } }, { replace: true });
  };
  return tags.length === 1 && tag !== undefined ? (
    <TagHead tagId={tag} views={views} count={count} onShowTag={showTag} />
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

export function DashboardScreen(props: DashboardScreenProps): ReactElement {
  return <DashboardScreenBody props={props} screen={useLibraryScreen(props)} />;
}

/** Today's screen drawn from the library's state, which the new look keeps across the looks. */
export function DashboardScreenBody({
  props,
  screen: state,
}: {
  readonly props: DashboardScreenProps;
  readonly screen: LibraryScreen;
}): ReactElement {
  const { now } = props;
  const { userData, views, route, opening, folderInfo, missing, waitKey, saves, ...screen } = state;
  const { open, notice, focus, close, listArea } = opening;

  if (route.page.kind === 'triage') {
    const back = (): void => {
      route.navigate('/');
    };
    return <TriageRoute folderInfo={folderInfo} views={views} now={now} onBack={back} />;
  }
  const pane = { ...screen.pane, banner: <Banners {...props} /> };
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
