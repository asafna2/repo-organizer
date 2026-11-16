// Try-out 2026-11-12 (D58): the popup on a repository page of github.com. The user's report: it
// asked at once where to save, while often the wish is to save the repository and edit it later,
// and there was no save button in sight. So the repository comes first ("This repo", with a
// one-click save, or "Edit" and its read-only "Notes and links" once the library has it: the
// user's feedback of 2026-11-12), and saving the page as a link to another repository is folded
// below it, one click away. Unfolded, the link form does not pick the page's own repository, and
// its "Save link" stays pinned below the scrolling part (capture-layout.tsx). Code review M3: the
// background saves and opens the dashboard; the popup closes on a save (`onSaved`). Perf
// (2026-11-12): the repository's view comes from its own read (RepoPageScreen), and the library
// for the form's destinations only once the form unfolds; until it is read the form stays folded.
import { useId, type ReactElement } from 'react';
import { useFolderInfo } from '@/features/folders/folder-context';
import type { RepoView } from '@/features/search/repo-view';
import { useT } from '@/shared/i18n/use-t';
import type { CapturedTab } from '@/shared/messaging/protocol-library';
import type { DashboardRoute } from '@/shared/navigation/open-dashboard';
import { ChevronIcon } from '@/shared/ui/icons';
import { CaptureNotice, readNotice } from './capture-layout';
import { CaptureForm } from './CaptureForm';
import type { GitHubPageRepo } from './github-page-repo';
import type { LinkStore } from './link-store';
import { RepoQuickSave } from './RepoQuickSave';
import { useQuickSave } from './use-quick-save';

export interface RepoPageCaptureProps {
  readonly repo: GitHubPageRepo;
  readonly tab: CapturedTab;
  /** The library's view of the page's repository, or null when the library does not have it. */
  readonly entry: RepoView | null;
  /** The library repositories (capture-targets.ts libraryReposOf), or null until read. */
  readonly library: readonly RepoView[] | null;
  readonly libraryFailed: boolean;
  readonly links: LinkStore;
  /** Code review P-L6: a later read of the repository failed; this view is the last one read. */
  readonly readFailed?: boolean;
  /** The link form is unfolded. */
  readonly expanded: boolean;
  readonly onToggle: () => void;
  readonly onOpenDashboard: (route?: DashboardRoute) => void;
  /** After a quick save: the background opens the dashboard, and the popup closes. */
  readonly onSaved: () => void;
}

const TOKEN_ROUTE: DashboardRoute = '#/onboarding/token';

/**
 * Code review L7: `controls` names the part it unfolded. Code review P-L7: that part is there as
 * soon as it unfolds, with the notice of the library's read until the form can show.
 */
function LinkToggle(props: {
  readonly expanded: boolean;
  readonly controls: string | undefined;
  readonly onToggle: () => void;
}) {
  const { t } = useT();
  return (
    <button
      type="button"
      aria-expanded={props.expanded}
      aria-controls={props.controls}
      onClick={props.onToggle}
      className="flex min-h-11 w-full cursor-pointer items-center justify-between gap-2 border-b border-line text-start text-[13.5px] font-bold"
    >
      <span>{t('popup.repo.linkToggle')}</span>
      <ChevronIcon className={`size-4 flex-none ${props.expanded ? 'rotate-180' : ''}`} />
    </button>
  );
}

/** What an unfolded form shows while it cannot show itself: the library's read, or no library. */
function foldedNoticeOf(props: RepoPageCaptureProps, empty: boolean): ReactElement | null {
  if (!props.expanded) {
    return null;
  }
  const reading = readNotice({ failed: props.libraryFailed, loading: props.library === null });
  return reading ?? (empty ? <CaptureNotice messageKey="capture.emptyLibrary" /> : null);
}

export function RepoPageCapture(props: RepoPageCaptureProps): ReactElement {
  const { repo, entry, library, links, onOpenDashboard } = props;
  const { tree } = useFolderInfo();
  const formId = useId();
  // No repository and no folder yet: the link form has nowhere to save.
  const empty = library !== null && library.length === 0 && tree.roots.length === 0;
  const folded = !props.expanded || library === null || empty;
  const quick = useQuickSave(repo.fullName, props.onSaved);
  const lead = (
    <>
      {/* The slot stays in place, so the parts below keep their state when an alert comes. */}
      {props.readFailed === true ? (
        <CaptureNotice messageKey="errors.capture.readFailed" alert />
      ) : null}
      <RepoQuickSave
        {...{ repo, entry, quick, links }}
        linked={props.tab.source === 'pending'}
        onEdit={(found) => {
          onOpenDashboard(`#/repo/${found.fullName}`);
        }}
        onTokenSettings={() => {
          onOpenDashboard(TOKEN_ROUTE);
        }}
      />
      <LinkToggle
        expanded={props.expanded}
        controls={props.expanded ? formId : undefined}
        onToggle={props.onToggle}
      />
    </>
  );
  return (
    <CaptureForm
      {...{ tab: props.tab, library: library ?? [], lead, onOpenDashboard, folded, formId }}
      store={links}
      mode="popup"
      pickPageRepo={false}
      foldedNotice={foldedNoticeOf(props, empty)}
    />
  );
}
