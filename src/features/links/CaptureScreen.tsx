// The capture page of the popup and of the dashboard route `#/capture` (T7.17, T7.18, PRD 3.1):
// the tab comes once from the background (use-captured-tab.ts), the library and the folder tree
// live from IndexedDB, read directly like the dashboard does (same origin), and the links are
// written through the link store. It never starts a sync (the popup is small, D12), so it does
// not reuse the library screen. A tab that cannot be saved says why; on `#/capture`, where the
// active tab is the dashboard itself, "nothing is pending" is the useful answer instead.
// Try-out 2026-11-08: in the popup, a tab whose URL the browser hides (chrome:// pages, where
// activeTab grants nothing) is not an error: a quiet line says the page cannot be saved, and
// opening the dashboard is the action.
import { useMemo, type ReactElement } from 'react';
import { useLiveRepos } from '@/features/dashboard-ui/use-live-repos';
import { useLiveUserData } from '@/features/dashboard-ui/use-live-user-data';
import { createUserStores } from '@/features/dashboard-ui/user-stores';
import { FolderInfoProvider, folderInfoOf } from '@/features/folders/folder-context';
import { EMPTY_USER_DATA, buildRepoViews } from '@/features/search/repo-view';
import { getDb, type RepoOrganizerDb } from '@/shared/db/db';
import type { MessageKey } from '@/shared/i18n/en';
import { useT } from '@/shared/i18n/use-t';
import type { DashboardRoute } from '@/shared/navigation/open-dashboard';
import { libraryReposOf } from './capture-targets';
import { CaptureForm } from './CaptureForm';
import { useCapturedTab, type ReadCapturedTab } from './use-captured-tab';

export interface CaptureScreenProps {
  readonly mode: 'popup' | 'page';
  readonly onOpenDashboard: (route?: DashboardRoute) => void;
  /** `#/capture`: called after a save that every destination took. */
  readonly onDone?: () => void;
  /** `capture/activeTab` by default. */
  readonly readTab?: ReadCapturedTab;
  readonly db?: RepoOrganizerDb;
}

/** On `#/capture` the active tab is the dashboard: no scheme to blame, nothing is pending. */
const NOTHING_PENDING: ReadonlySet<MessageKey> = new Set([
  'errors.capture.scheme',
  'errors.capture.noTab',
  'errors.capture.invalid',
]);

function Notice(props: { readonly messageKey: MessageKey; readonly alert?: boolean }) {
  const { t } = useT();
  return (
    <p
      role={props.alert === true ? 'alert' : undefined}
      className={props.alert === true ? 'text-sm font-bold text-danger' : 'text-sm text-ink2'}
    >
      {t(props.messageKey)}
    </p>
  );
}

/** The popup on a page it cannot read: a quiet line and the dashboard as the main action. */
function Unsavable(props: { readonly onOpenDashboard: () => void }): ReactElement {
  const { t } = useT();
  return (
    <div className="flex flex-col items-start gap-3">
      <p className="text-sm text-ink2">{t('capture.unsavable')}</p>
      <button
        type="button"
        onClick={props.onOpenDashboard}
        className="min-h-11 cursor-pointer border-2 border-inv bg-inv px-4 font-bold text-inv"
      >
        {t('capture.openDashboard')}
      </button>
    </div>
  );
}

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

export function CaptureScreen(props: CaptureScreenProps): ReactElement {
  const db = props.db ?? getDb();
  const tab = useCapturedTab(props.readTab);
  const { library, folders, failed } = useCaptureLibrary(db);
  const store = useMemo(() => createUserStores(db).links, [db]);
  if (tab.kind === 'failed') {
    if (props.mode === 'page' && NOTHING_PENDING.has(tab.messageKey)) {
      return <Notice messageKey="capture.nothing" />;
    }
    return tab.messageKey === 'errors.capture.noTab' ? (
      <Unsavable
        onOpenDashboard={() => {
          props.onOpenDashboard();
        }}
      />
    ) : (
      <Notice messageKey={tab.messageKey} alert />
    );
  }
  if (failed) {
    return <Notice messageKey="errors.capture.readFailed" alert />;
  }
  if (tab.kind === 'loading' || library === null) {
    return <Notice messageKey="capture.loading" />;
  }
  if (library.length === 0 && folders.tree.roots.length === 0) {
    return <Notice messageKey="capture.emptyLibrary" />;
  }
  return (
    <FolderInfoProvider value={folders}>
      <CaptureForm
        tab={tab.tab}
        library={library}
        store={store}
        mode={props.mode}
        onOpenDashboard={props.onOpenDashboard}
        {...(props.onDone === undefined ? {} : { onDone: props.onDone })}
      />
    </FolderInfoProvider>
  );
}
