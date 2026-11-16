// The tab capture form (T7.17, T7.18, FR-17, Capture.dc.html), shared by the popup and the
// dashboard route `#/capture`. It saves the captured tab, whose address came from the background
// (`capture/activeTab`), as one link per picked destination: library repositories and folders.
// The repository of a captured github.com page of the library is picked at once (try-out
// 2026-11-12: except in the popup on that repository's own page, where the quick save owns it).
// Nothing is written before "Save link". The popup then offers undo and the dashboard (at the one
// saved repository or folder); the `#/capture` page finishes on its own (T7.18).
import { useState, type ReactElement, type ReactNode } from 'react';
import { useFolderInfo } from '@/features/folders/folder-context';
import { flattenTree, type FolderTree } from '@/features/folders/folder-tree';
import type { RepoView } from '@/features/search/repo-view';
import { useT } from '@/shared/i18n/use-t';
import type { CapturedTab } from '@/shared/messaging/protocol-library';
import type { DashboardRoute } from '@/shared/navigation/open-dashboard';
import { CaptureBody, CaptureColumn, CaptureFooter, type CaptureMode } from './capture-layout';
import type { SavedTarget } from './capture-save';
import { pageRepoIdOf } from './capture-targets';
import { CaptureSaved, Refusals, type RefusedGroup } from './CaptureSaved';
import { CaptureTabCard } from './CaptureTabCard';
import { CaptureTargets } from './CaptureTargets';
import type { LinkOwner, LinkStore } from './link-store';
import { useCaptureFlow, type CapturePhase } from './use-capture-flow';

export interface CaptureFormProps {
  readonly tab: CapturedTab;
  /** The library repositories (capture-targets.ts libraryReposOf). */
  readonly library: readonly RepoView[];
  readonly store: LinkStore;
  /** `page`: the dashboard route `#/capture`, which finishes after a save (T7.18). */
  readonly mode: CaptureMode;
  readonly onOpenDashboard: (route?: DashboardRoute) => void;
  /** The page: called once every destination took the link. */
  readonly onDone?: () => void;
  /** How long the page shows its status before it finishes. */
  readonly finishDelayMs?: number;
  /**
   * Try-out 2026-11-12: picks the repository of a captured github.com page at once (the default).
   * The popup on that repository's own page leaves it out: its quick save owns the repository.
   */
  readonly pickPageRepo?: boolean;
  /** Try-out 2026-11-12: what comes first in the scrolling part (the popup's "This repo"). */
  readonly lead?: ReactNode;
  /**
   * Try-out 2026-11-12: only the lead shows, with `foldedNotice` below it (the popup's folded
   * link form). The parts stay in place, so unfolding keeps the focus on the lead's toggle.
   */
  readonly folded?: boolean;
  readonly foldedNotice?: ReactNode;
  /** Code review L7: the id of the form's own part, which the lead's toggle names. */
  readonly formId?: string;
}

const FINISH_DELAY_MS = 1200;

function nameOf(owner: LinkOwner, library: readonly RepoView[], tree: FolderTree): string {
  return 'repoId' in owner
    ? (library.find((repo) => repo.id === owner.repoId)?.fullName ?? '')
    : (tree.byId.get(owner.folderId)?.folder.name ?? '');
}

function refusedGroups(
  failed: Extract<CapturePhase, { kind: 'editing' }>['refused'],
  name: (owner: LinkOwner) => string,
): readonly RefusedGroup[] {
  const keys = [...new Set(failed.map((entry) => entry.messageKey))];
  return keys.map((messageKey) => ({
    messageKey,
    names: failed.filter((entry) => entry.messageKey === messageKey).map((e) => name(e.owner)),
  }));
}

/** The dashboard route of the one saved destination, else the library. */
function routeOf(saved: readonly SavedTarget[], name: (owner: LinkOwner) => string) {
  const [only, ...rest] = saved;
  if (only === undefined || rest.length > 0) {
    return undefined;
  }
  const { owner } = only;
  return 'repoId' in owner
    ? (`#/repo/${name(owner)}` as const)
    : (`#/folders/${owner.folderId}` as const);
}

function usePicks(tab: CapturedTab, library: readonly RepoView[], pickPageRepo: boolean) {
  const [repos, setRepos] = useState<ReadonlySet<number>>(() => {
    const pageRepo = pickPageRepo ? pageRepoIdOf(tab.url, library) : null;
    return new Set(pageRepo === null ? [] : [pageRepo]);
  });
  const [folders, setFolders] = useState<readonly string[]>([]);
  const toggleRepo = (id: number, on: boolean): void => {
    setRepos((current) =>
      on ? new Set([...current, id]) : new Set([...current].filter((each) => each !== id)),
    );
  };
  const toggleFolder = (id: string, on: boolean): void => {
    setFolders((current) => (on ? [...current, id] : current.filter((each) => each !== id)));
  };
  return { repos, folders, toggleRepo, toggleFolder };
}

function Footer(props: {
  readonly mode: CaptureMode;
  readonly count: number;
  readonly busy: boolean;
  readonly onSave: () => void;
}): ReactElement {
  const { t } = useT();
  const enabled = props.count > 0 && !props.busy;
  return (
    <CaptureFooter mode={props.mode}>
      <span className="flex-auto text-[13px] text-ink2">
        {props.count === 0 ? t('capture.pickedNone') : t('capture.picked', { count: props.count })}
      </span>
      <button
        type="button"
        aria-disabled={!enabled}
        onClick={enabled ? props.onSave : undefined}
        className={`min-h-11 border-2 px-[18px] font-bold ${
          enabled
            ? 'cursor-pointer border-inv bg-inv text-inv'
            : 'cursor-not-allowed border-line bg-soft text-ink3'
        }`}
      >
        {t(props.busy ? 'capture.saving' : 'capture.save')}
      </button>
    </CaptureFooter>
  );
}

function SavedView(props: {
  readonly phase: Extract<CapturePhase, { kind: 'saved' }>;
  readonly name: (owner: LinkOwner) => string;
  readonly onUndo: () => void;
  readonly onOpenDashboard: (route?: DashboardRoute) => void;
}): ReactElement {
  const { phase, name } = props;
  const { saved, failed } = phase.outcome;
  return (
    <div className="flex flex-col gap-3">
      <CaptureSaved
        savedNames={saved.map((target) => name(target.owner))}
        finishing={phase.finishing}
        onUndo={props.onUndo}
        onOpen={() => {
          props.onOpenDashboard(routeOf(saved, name));
        }}
      />
      <Refusals groups={refusedGroups(failed, name)} />
    </div>
  );
}

/** The picked destinations in display order: repositories as listed, then folders as in the tree. */
function targetsOf(
  picks: ReturnType<typeof usePicks>,
  library: readonly RepoView[],
  tree: FolderTree,
): readonly LinkOwner[] {
  const folderOrder = flattenTree(tree).map((node) => node.folder.id);
  return [
    ...library.filter((repo) => picks.repos.has(repo.id)).map((repo) => ({ repoId: repo.id })),
    ...folderOrder.filter((id) => picks.folders.includes(id)).map((folderId) => ({ folderId })),
  ];
}

function PhaseNotice(props: {
  readonly phase: CapturePhase;
  readonly name: (owner: LinkOwner) => string;
}): ReactElement | null {
  const { t } = useT();
  const { phase } = props;
  if (phase.kind === 'editing') {
    return <Refusals groups={refusedGroups(phase.refused, props.name)} />;
  }
  if (phase.kind !== 'undone') {
    return null;
  }
  return (
    <p role={phase.error === null ? 'status' : 'alert'} className="text-sm text-ink2">
      {t(phase.error ?? 'capture.undone')}
    </p>
  );
}

/** Where to save: the library's repositories (searched) and the folders. */
function Destinations(props: {
  readonly library: readonly RepoView[];
  readonly picks: ReturnType<typeof usePicks>;
}): ReactElement {
  const { t } = useT();
  const [query, setQuery] = useState('');
  const { library, picks } = props;
  return (
    <section className="flex flex-col gap-2">
      <h2 className="text-[12.5px] font-extrabold tracking-[0.08em]">{t('capture.saveTo')}</h2>
      <CaptureTargets
        {...{ library, query, onQueryChange: setQuery }}
        pickedRepos={picks.repos}
        onToggleRepo={picks.toggleRepo}
        pickedFolders={picks.folders}
        onToggleFolder={picks.toggleFolder}
      />
    </section>
  );
}

/** The form's state: the link's name, the picked destinations and the flow of the save. */
function useCaptureForm(props: CaptureFormProps) {
  const { tree } = useFolderInfo();
  const { tab, library } = props;
  const [title, setTitle] = useState(tab.title);
  const picks = usePicks(tab, library, props.pickPageRepo ?? true);
  const flow = useCaptureFlow({
    store: props.store,
    page: props.mode === 'page',
    finishDelayMs: props.finishDelayMs ?? FINISH_DELAY_MS,
    ...(props.onDone === undefined ? {} : { onDone: props.onDone }),
  });
  const name = (owner: LinkOwner): string => nameOf(owner, library, tree);
  return { tree, title, setTitle, picks, flow, name };
}

export function CaptureForm(props: CaptureFormProps): ReactElement {
  const { tab, library, mode, lead } = props;
  const { tree, title, setTitle, picks, flow, name } = useCaptureForm(props);
  const { phase } = flow;
  // The column and the body always come first, so the lead keeps its place (and its focus).
  if (props.folded === true || phase.kind === 'saved') {
    return (
      <CaptureColumn mode={mode}>
        <CaptureBody mode={mode}>
          {lead}
          {phase.kind === 'saved' ? (
            <SavedView
              {...{ phase, name }}
              onUndo={flow.undo}
              onOpenDashboard={props.onOpenDashboard}
            />
          ) : props.foldedNotice === undefined || props.foldedNotice === null ? null : (
            // Code review P-L7: the notice stands in the form's own part, which a toggle names.
            <div id={props.formId} className="flex flex-col gap-4">
              {props.foldedNotice}
            </div>
          )}
        </CaptureBody>
      </CaptureColumn>
    );
  }
  const targets = targetsOf(picks, library, tree);
  return (
    <CaptureColumn mode={mode}>
      <CaptureBody mode={mode}>
        {lead}
        <div id={props.formId} className="flex flex-col gap-4">
          <CaptureTabCard tab={tab} title={title} onTitleChange={setTitle} />
          <Destinations library={library} picks={picks} />
          <PhaseNotice phase={phase} name={name} />
        </div>
      </CaptureBody>
      <Footer
        {...{ mode, count: targets.length, busy: phase.kind === 'saving' }}
        onSave={() => {
          flow.save({ url: tab.url, title }, targets);
        }}
      />
    </CaptureColumn>
  );
}
