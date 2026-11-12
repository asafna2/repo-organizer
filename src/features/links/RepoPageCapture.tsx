// Try-out 2026-11-12 (D58): the popup on a repository page of github.com. The user's report: it
// asked at once where to save, while often the wish is to save the repository and edit it later,
// and there was no save button in sight. So the repository comes first ("This repo", with a
// one-click save, or "Edit" and its read-only "Notes and links" once the library has it: the
// user's feedback of 2026-11-12), and saving the page as a link to another repository is folded
// below it, one click away. Unfolded, the link form does not pick the page's own repository, and
// its "Save link" stays pinned below the scrolling part (capture-layout.tsx). Code review M3: the
// background saves and opens the dashboard; the popup closes on a save (`onSaved`).
import { useId, useState, type ReactElement } from 'react';
import type { UserStores } from '@/features/dashboard-ui/user-stores';
import type { RepoView } from '@/features/search/repo-view';
import { useT } from '@/shared/i18n/use-t';
import type { CapturedTab } from '@/shared/messaging/protocol-library';
import type { DashboardRoute } from '@/shared/navigation/open-dashboard';
import { ChevronIcon } from '@/shared/ui/icons';
import { CaptureNotice } from './capture-layout';
import { CaptureForm } from './CaptureForm';
import type { GitHubPageRepo } from './github-page-repo';
import { RepoQuickSave } from './RepoQuickSave';
import { useQuickSave } from './use-quick-save';

export interface RepoPageCaptureProps {
  readonly repo: GitHubPageRepo;
  readonly tab: CapturedTab;
  /** The library repositories (capture-targets.ts libraryReposOf). */
  readonly library: readonly RepoView[];
  /** No repository and no folder yet: the link form has nowhere to save. */
  readonly empty: boolean;
  readonly stores: Pick<UserStores, 'links'>;
  readonly onOpenDashboard: (route?: DashboardRoute) => void;
  /** After a quick save: the background opens the dashboard, and the popup closes. */
  readonly onSaved: () => void;
}

const TOKEN_ROUTE: DashboardRoute = '#/onboarding/token';

/** Code review L7: `controls` names the part it unfolded, once that part is there. */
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

export function RepoPageCapture(props: RepoPageCaptureProps): ReactElement {
  const { repo, library, stores, onOpenDashboard } = props;
  const [expanded, setExpanded] = useState(false);
  const formId = useId();
  const folded = !expanded || props.empty;
  const key = repo.fullName.toLowerCase();
  const entry = library.find((view) => view.fullName.toLowerCase() === key) ?? null;
  const quick = useQuickSave(repo.fullName, props.onSaved);
  const lead = (
    <>
      <RepoQuickSave
        {...{ repo, entry, quick }}
        links={stores.links}
        linked={props.tab.source === 'pending'}
        onEdit={(found) => {
          onOpenDashboard(`#/repo/${found.fullName}`);
        }}
        onTokenSettings={() => {
          onOpenDashboard(TOKEN_ROUTE);
        }}
      />
      <LinkToggle
        expanded={expanded}
        controls={folded ? undefined : formId}
        onToggle={() => {
          setExpanded((open) => !open);
        }}
      />
    </>
  );
  return (
    <CaptureForm
      {...{ tab: props.tab, library, lead, onOpenDashboard, folded, formId }}
      store={stores.links}
      mode="popup"
      pickPageRepo={false}
      foldedNotice={expanded ? <CaptureNotice messageKey="capture.emptyLibrary" /> : null}
    />
  );
}
