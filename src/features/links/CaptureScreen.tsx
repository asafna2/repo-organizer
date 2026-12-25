// The capture page of the popup and of the dashboard route `#/capture` (T7.17, T7.18, PRD 3.1):
// the tab comes once from the background (use-captured-tab.ts), the library and the folder tree
// live from IndexedDB, read directly like the dashboard does (same origin), and the links are
// written through the link store. It never starts a sync (the popup is small, D12), so it does
// not reuse the library screen. A tab that cannot be saved says why; on `#/capture`, where the
// active tab is the dashboard itself, "nothing is pending" is the useful answer instead.
// Try-out 2026-11-08: in the popup, a tab whose URL the browser hides (chrome:// pages, where
// activeTab grants nothing) is not an error: a quiet line says the page cannot be saved, and
// opening the dashboard is the action: the popup head's own "Open dashboard" (round 1 report: no
// second one below it). Perf (2026-11-12, the user's report of a slow popup): on a repository page
// the popup reads that repository alone (RepoPageScreen); the whole library, for the link form's
// destinations, only once the form unfolds. Which read a page needs is known from its tab, which
// the popup asked for before it loaded (popup/main.tsx): an answer that came by then is the first
// state, and nothing more is read. Code review P-M2: an answer still missing LATE_TAB_MS after the
// capture drew (a service worker slow to start) has the whole library read meanwhile, so another
// page waits for one of the two, not both; a late answer that names a repository page stops that
// read. Within the grace nothing is read: the usual late answer lands about 20 ms after the popup
// drew, and a repository page then waited for a read it dropped. `#/capture` always needs the
// library and reads it at once.
import { useEffect, useMemo, useState, type ReactElement } from 'react';
import { uiSyncMeta } from '@/features/dashboard-ui/ui-sync-meta';
import { FolderInfoProvider } from '@/features/folders/folder-context';
import { getDb, type RepoOrganizerDb } from '@/shared/db/db';
import type { MessageKey } from '@/shared/i18n/en';
import type { DashboardRoute } from '@/shared/navigation/open-dashboard';
import { CaptureBody, CaptureNotice, readNotice, type CaptureMode } from './capture-layout';
import { CaptureForm } from './CaptureForm';
import { githubRepoOf } from './github-page-repo';
import { createLinkStore, type LinkStore } from './link-store';
import { RepoPageScreen } from './RepoPageScreen';
import { useCaptureLibrary, type CaptureLibrary } from './use-capture-library';
import {
  useCapturedTab,
  type CapturedTabState,
  type PeekCapturedTab,
  type ReadCapturedTab,
} from './use-captured-tab';

export interface CaptureScreenProps {
  readonly mode: CaptureMode;
  readonly onOpenDashboard: (route?: DashboardRoute) => void;
  /** `#/capture`: called after a save that every destination took. */
  readonly onDone?: () => void;
  /** The popup: closes it, after a quick save the background finishes (code review M3). */
  readonly onClose?: () => void;
  /** `capture/activeTab` by default. */
  readonly readTab?: ReadCapturedTab;
  /** The tab's answer when it came before the capture drew (the popup's early ask). */
  readonly peekTab?: PeekCapturedTab;
  readonly db?: RepoOrganizerDb;
  /** D63: the fork tags setting, for the views of the library; off when left out. */
  readonly forkTags?: boolean;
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

/** Why there is no capture yet: the tab is still coming, or it cannot be saved. */
function tabNotice(
  mode: CaptureMode,
  tab: Exclude<CapturedTabState, { readonly kind: 'ready' }>,
): ReactElement {
  if (tab.kind === 'loading') {
    return <CaptureNotice messageKey="capture.loading" />;
  }
  if (mode === 'page' && NOTHING_PENDING.has(tab.messageKey)) {
    return <CaptureNotice messageKey="capture.nothing" />;
  }
  return tab.messageKey === 'errors.capture.noTab' ? (
    <CaptureNotice messageKey="capture.unsavable" />
  ) : (
    <CaptureNotice messageKey={tab.messageKey} alert />
  );
}

/** The capture of a page that is not a repository's: the form, once the library is read. */
function LibraryCapture(props: {
  readonly mode: CaptureMode;
  readonly tab: Extract<CapturedTabState, { readonly kind: 'ready' }>['tab'];
  readonly full: CaptureLibrary;
  readonly links: LinkStore;
  readonly onOpenDashboard: (route?: DashboardRoute) => void;
  readonly onDone?: () => void;
}): ReactElement {
  const { mode, full } = props;
  const notice = readNotice({ failed: full.failed, loading: full.library === null });
  if (notice !== null || full.library === null) {
    return <CaptureBody mode={mode}>{notice}</CaptureBody>;
  }
  if (full.library.length === 0 && full.folders.tree.roots.length === 0) {
    return (
      <CaptureBody mode={mode}>
        <CaptureNotice messageKey="capture.emptyLibrary" />
      </CaptureBody>
    );
  }
  return (
    <FolderInfoProvider value={full.folders}>
      <CaptureForm
        {...{ mode, tab: props.tab, library: full.library, onOpenDashboard: props.onOpenDashboard }}
        store={props.links}
        {...(props.onDone === undefined ? {} : { onDone: props.onDone })}
      />
    </FolderInfoProvider>
  );
}

/** How long a missing tab answer keeps the whole library unread (code review P-M2). */
export const LATE_TAB_MS = 100;

/** True once `waiting` has lasted `ms`, while it lasts. */
function useLate(waiting: boolean, ms: number): boolean {
  const [late, setLate] = useState(false);
  useEffect(() => {
    if (!waiting) {
      return undefined;
    }
    const timer = setTimeout(() => {
      setLate(true);
    }, ms);
    return () => {
      clearTimeout(timer);
    };
  }, [waiting, ms]);
  return waiting && late;
}

export function CaptureScreen(props: CaptureScreenProps): ReactElement {
  const db = props.db ?? getDb();
  const tab = useCapturedTab(props.readTab, props.peekTab);
  const [linkFormOpen, setLinkFormOpen] = useState(false);
  // Try-out 2026-11-12 (D58): in the popup, a repository page leads with that repository.
  const pageRepo =
    props.mode === 'popup' && tab.kind === 'ready' ? githubRepoOf(tab.tab.url) : null;
  const late = useLate(tab.kind === 'loading', LATE_TAB_MS);
  const needed =
    props.mode === 'page' || (tab.kind === 'ready' && (pageRepo === null || linkFormOpen));
  const full = useCaptureLibrary(db, {
    enabled: late || needed,
    forkTags: props.forkTags ?? false,
  });
  // Perf (2026-11-12): the one store a capture writes, without loading every other one.
  const links = useMemo(() => createLinkStore(db, { meta: uiSyncMeta(db) }), [db]);
  if (tab.kind !== 'ready') {
    return <CaptureBody mode={props.mode}>{tabNotice(props.mode, tab)}</CaptureBody>;
  }
  const shared = { tab: tab.tab, full, links, onOpenDashboard: props.onOpenDashboard };
  return pageRepo === null ? (
    <LibraryCapture
      {...shared}
      mode={props.mode}
      {...(props.onDone === undefined ? {} : { onDone: props.onDone })}
    />
  ) : (
    <RepoPageScreen
      {...shared}
      {...{ db, repo: pageRepo }}
      linkFormOpen={linkFormOpen}
      onToggleLinkForm={() => {
        setLinkFormOpen((open) => !open);
      }}
      onSaved={props.onClose ?? stayOpen}
      forkTags={props.forkTags ?? false}
    />
  );
}
