// Perf (2026-11-12, the user's report of a slow popup): the popup on a repository page reads that
// repository alone (use-page-entry.ts) and shows "This repo" as soon as it is read, whatever the
// size of the library; the folder tree of the same read names its folders and serves the link
// form. The whole library, for the form's destinations, is CaptureScreen's read: it comes once the
// form unfolds (`linkFormOpen`), whose state lives there so that read can follow it.
import { useMemo, type ReactElement } from 'react';
import { FolderInfoProvider, folderInfoOf } from '@/features/folders/folder-context';
import type { RepoOrganizerDb } from '@/shared/db/db';
import type { CapturedTab } from '@/shared/messaging/protocol-library';
import type { DashboardRoute } from '@/shared/navigation/open-dashboard';
import { CaptureBody, readNotice } from './capture-layout';
import type { GitHubPageRepo } from './github-page-repo';
import type { LinkStore } from './link-store';
import { RepoPageCapture } from './RepoPageCapture';
import type { CaptureLibrary } from './use-capture-library';
import { usePageEntry } from './use-page-entry';

export interface RepoPageScreenProps {
  readonly tab: CapturedTab;
  readonly repo: GitHubPageRepo;
  readonly db: RepoOrganizerDb;
  /** The whole library, read only while the link form is open (CaptureScreen). */
  readonly full: CaptureLibrary;
  readonly links: LinkStore;
  readonly linkFormOpen: boolean;
  readonly onToggleLinkForm: () => void;
  readonly onOpenDashboard: (route?: DashboardRoute) => void;
  /** After a quick save: the background opens the dashboard, and the popup closes. */
  readonly onSaved: () => void;
  /** D63: an own fork lists its original's tags (settings.v1 `forkTags`); off when left out. */
  readonly forkTags?: boolean;
}

export function RepoPageScreen(props: RepoPageScreenProps): ReactElement {
  const { page, failed } = usePageEntry(props.db, props.repo.fullName, props.forkTags ?? false);
  const folders = useMemo(() => (page === null ? null : folderInfoOf(page.tree)), [page]);
  if (page === null || folders === null) {
    return <CaptureBody mode="popup">{readNotice({ failed, loading: page === null })}</CaptureBody>;
  }
  // Code review P-L6: a later failed run keeps the last view, with the alert above it.
  return (
    <FolderInfoProvider value={folders}>
      <RepoPageCapture
        {...{ tab: props.tab, repo: props.repo, entry: page.entry, links: props.links }}
        readFailed={failed}
        library={props.full.library}
        libraryFailed={props.full.failed}
        expanded={props.linkFormOpen}
        onToggle={props.onToggleLinkForm}
        onOpenDashboard={props.onOpenDashboard}
        onSaved={props.onSaved}
      />
    </FolderInfoProvider>
  );
}
