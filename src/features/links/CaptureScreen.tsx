// The capture page of the popup and of the dashboard route `#/capture` (T7.17, T7.18, PRD 3.1):
// the tab comes once from the background (use-captured-tab.ts), the library and the folder tree
// live from IndexedDB, read directly like the dashboard does (same origin), and the links are
// written through the link store. It never starts a sync (the popup is small, D12), so it does
// not reuse the library screen. A tab that cannot be saved says why; on `#/capture`, where the
// active tab is the dashboard itself, "nothing is pending" is the useful answer instead.
// Try-out 2026-11-08: in the popup, a tab whose URL the browser hides (chrome:// pages, where
// activeTab grants nothing) is not an error: a quiet line says the page cannot be saved, and
// opening the dashboard is the action: the popup head's own "Open dashboard" (round 1 report: no
// second one below it).
import { useMemo, type ReactElement } from 'react';
import { useLiveRepos } from '@/features/dashboard-ui/use-live-repos';
import { useLiveUserData } from '@/features/dashboard-ui/use-live-user-data';
import { createUserStores } from '@/features/dashboard-ui/user-stores';
import { FolderInfoProvider, folderInfoOf } from '@/features/folders/folder-context';
import { EMPTY_USER_DATA, buildRepoViews } from '@/features/search/repo-view';
import { getDb, type RepoOrganizerDb } from '@/shared/db/db';
import type { MessageKey } from '@/shared/i18n/en';
import type { DashboardRoute } from '@/shared/navigation/open-dashboard';
import { CaptureBody, CaptureNotice, type CaptureMode } from './capture-layout';
import { libraryReposOf } from './capture-targets';
import { CaptureForm } from './CaptureForm';
import { githubRepoOf } from './github-page-repo';
import { RepoPageCapture } from './RepoPageCapture';
import { useCapturedTab, type ReadCapturedTab } from './use-captured-tab';

export interface CaptureScreenProps {
  readonly mode: CaptureMode;
  readonly onOpenDashboard: (route?: DashboardRoute) => void;
  /** `#/capture`: called after a save that every destination took. */
  readonly onDone?: () => void;
  /** The popup: closes it, after a quick save the background finishes (code review M3). */
  readonly onClose?: () => void;
  /** `capture/activeTab` by default. */
  readonly readTab?: ReadCapturedTab;
  readonly db?: RepoOrganizerDb;
}

function stayOpen(): void {
  // The `#/capture` page has no quick save: nothing closes.
}

/** On `#/capture` the active tab is the dashboard: no scheme to blame, nothing is pending. */
const NOTHING_PENDING: ReadonlySet<MessageKey> = new Set([
  'errors.capture.scheme',
  'errors.capture.noTab',
  'errors.capture.invalid',
]);

function useCaptureLibrary(db: RepoOrganizerDb) {
  const { repos, failed } = useLiveRepos({ db });
  const live = useLiveUserData({ db });
  const read = live.data !== EMPTY_USER_DATA || live.failed;
  const library = useMemo(
    () => (repos === null ? null : libraryReposOf(buildRepoViews(repos, live.data))),
    [repos, live.data],
  );
  const folders = useMemo(() => folderInfoOf(live.data.folderTree), [live.data.folderTree]);
  return { library: read ? library : null, folders, failed: failed || live.failed };
}

/** Why there is no form to show yet, or null when the form can show. */
function waitingNotice(
  mode: CaptureMode,
  tab: ReturnType<typeof useCapturedTab>,
  state: { readonly failed: boolean; readonly loading: boolean },
): ReactElement | null {
  if (tab.kind === 'failed') {
    if (mode === 'page' && NOTHING_PENDING.has(tab.messageKey)) {
      return <CaptureNotice messageKey="capture.nothing" />;
    }
    return tab.messageKey === 'errors.capture.noTab' ? (
      <CaptureNotice messageKey="capture.unsavable" />
    ) : (
      <CaptureNotice messageKey={tab.messageKey} alert />
    );
  }
  if (state.failed) {
    return <CaptureNotice messageKey="errors.capture.readFailed" alert />;
  }
  return tab.kind === 'loading' || state.loading ? (
    <CaptureNotice messageKey="capture.loading" />
  ) : null;
}

export function CaptureScreen(props: CaptureScreenProps): ReactElement {
  const db = props.db ?? getDb();
  const tab = useCapturedTab(props.readTab);
  const { library, folders, failed } = useCaptureLibrary(db);
  const stores = useMemo(() => createUserStores(db), [db]);
  const waiting = waitingNotice(props.mode, tab, { failed, loading: library === null });
  if (waiting !== null || tab.kind !== 'ready' || library === null) {
    return <CaptureBody mode={props.mode}>{waiting}</CaptureBody>;
  }
  const empty = library.length === 0 && folders.tree.roots.length === 0;
  // Try-out 2026-11-12 (D58): in the popup, a repository page leads with that repository.
  const pageRepo = props.mode === 'popup' ? githubRepoOf(tab.tab.url) : null;
  if (pageRepo === null && empty) {
    return (
      <CaptureBody mode={props.mode}>
        <CaptureNotice messageKey="capture.emptyLibrary" />
      </CaptureBody>
    );
  }
  const shared = { tab: tab.tab, library, onOpenDashboard: props.onOpenDashboard };
  return (
    <FolderInfoProvider value={folders}>
      {pageRepo === null ? (
        <CaptureForm
          {...shared}
          store={stores.links}
          mode={props.mode}
          {...(props.onDone === undefined ? {} : { onDone: props.onDone })}
        />
      ) : (
        <RepoPageCapture
          {...shared}
          {...{ repo: pageRepo, empty, stores }}
          onSaved={props.onClose ?? stayOpen}
        />
      )}
    </FolderInfoProvider>
  );
}
