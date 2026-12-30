// The panel of a repository page (T7.08, T7.16, T7.24, GitHubInject #4). Round 3, D56 (the user's
// items 16 and 17, which reverse UI security review L-3 on the user's request): closed, it says at
// once whether the repository is in the library and how the viewer's fork stands, in one line of
// a fixed height, so a page script that reads the host's size learns nothing from what it says
// (the text itself remains findable, PRD 3.10). D59 (try-out 2026-11-12, the user's choice): the
// head also shows the folders and tags at once, and holds "Edit in dashboard", or "Save in
// extension" outside the library (RepoPanelHead.tsx). "Show details" (a trusted event, PRD 3.10)
// asks for the whole note and the links, and opens the tags with "+ Tag", the note with an
// explicit Save and the links with add and edit title; once saved, the details open at once. The
// closed panel is its head, and (D60, 2026-11-13, the user's choice B+D) for a repository with a
// note or links the note row under it (RepoNoteRow.tsx), with the start of the note, the first
// links and a card; the row stays while the details are open. So the host's height says whether
// the repository has a note or links, which the user accepted. The status line takes room only
// when it says something, and the details only once shown. The panel lines up with GitHub's
// content (`ro-page`). Everything that takes something away opens the repository in the dashboard
// (review M3). D65 (2026-12-30, the maintainer: the panel can hardly be seen): the folders and tags
// have a row of their own between the head and the note row, of a fixed 40px, so the host's height
// also says whether the repository has folders or tags, whose names the page can already read
// (R5-M1). Once "Save in extension" worked, the details open with the tag field ready: a step of
// that trusted click on a host in sight, which takes the focus only from the panel or a lost focus.
import { useState, type ReactElement } from 'react';
import { useFocusReturn } from '@/shared/hooks/use-focus-return';
import type { MessageKey } from '@/shared/i18n/en';
import type { Translate } from '@/shared/i18n/translate';
import { useT } from '@/shared/i18n/use-t';
import type {
  AnnotationDetail,
  LibraryState,
  LibrarySummary,
} from '@/shared/messaging/protocol-inject';
import type { PageAction } from './InjectToolbar';
import { hasSummaryRow, RepoHeadSummary, SHOW_SUMMARY_INLINE } from './RepoHeadSummary';
import { hasNoteRow, RepoNoteRow } from './RepoNoteRow';
import { RepoPageLinks } from './RepoPageLinks';
import { RepoPageNote } from './RepoPageNote';
import { RepoPageSaved } from './RepoPageSaved';
import { RepoPageTags } from './RepoPageTags';
import { PanelHead } from './RepoPanelHead';
import { DueMark, StarredDate } from './SummaryParts';
import { useLibraryState } from './use-library-state';
import { isExpanded, useRepoPanel, type RepoPanel } from './use-repo-panel';

export interface RepoPagePanelProps {
  readonly fullName: string;
  readonly onHide: PageAction;
  /** After a change: the page drops its cached summary of the repository and renders again. */
  readonly onChanged: () => void;
  /** The Hide button takes the lost focus as it mounts (after "Show", code review M4). */
  readonly focusHide?: boolean;
}

interface BodyProps {
  readonly fullName: string;
  readonly detail: AnnotationDetail;
  readonly panel: RepoPanel;
  readonly onChanged: () => void;
}

function PanelBody({ fullName, detail, panel, onChanged }: BodyProps): ReactElement {
  const changed = (next: AnnotationDetail) => {
    panel.setDetail(next);
    onChanged();
  };
  return (
    <>
      <RepoPageTags
        fullName={fullName}
        tags={detail.tags}
        inherited={detail.inherited}
        startAdding={panel.state.phase === 'open' && panel.state.addTag}
        onDetail={changed}
      />
      <RepoPageNote fullName={fullName} note={detail.note} onDetail={changed} />
      {panel.state.phase === 'open' ? (
        <RepoPageLinks
          fullName={fullName}
          links={panel.state.links}
          onLinks={(links) => {
            panel.setLinks(links);
            onChanged();
          }}
        />
      ) : null}
      <div className="ro-line">
        {detail.dueAt === null ? null : <DueMark dueAt={detail.dueAt} />}
        {detail.starredAt === null ? null : <StarredDate starredAt={detail.starredAt} />}
      </div>
      <RepoPageSaved
        fullName={fullName}
        inLibrary
        saved={detail.sources.saved}
        onChanged={onChanged}
      />
    </>
  );
}

interface ContentProps extends Pick<RepoPagePanelProps, 'fullName' | 'onChanged'> {
  readonly panel: RepoPanel;
  readonly state: LibraryState | null;
  /** After "Save in extension": the details of the repository that is now in the library. */
  readonly onSaved: () => void;
}

/** What the details say in each phase; nothing while closed. */
function contentOf(
  { fullName, panel, state, onChanged, onSaved }: ContentProps,
  t: Translate,
): ReactElement | null {
  switch (panel.state.phase) {
    case 'closed':
      return null;
    case 'loading':
      return <p className="ro-muted">{t('inject.panel.loading')}</p>;
    case 'failed':
      return <p className="ro-error">{t(panel.state.error)}</p>;
    case 'missing':
      return (
        <RepoPageSaved fullName={fullName} inLibrary={false} saved={false} onChanged={onSaved} />
      );
    case 'open':
      return (
        <>
          {/* D59: the switch back behind the click shows the same summary here. */}
          {!SHOW_SUMMARY_INLINE && state !== null && state.summary !== null ? (
            <RepoHeadSummary summary={state.summary} />
          ) : null}
          <PanelBody
            fullName={fullName}
            detail={panel.state.detail}
            panel={panel}
            onChanged={onChanged}
          />
        </>
      );
  }
}

function statusOf(error: MessageKey | null, t: Translate): string | null {
  return error === null ? null : t(error);
}

/** The details under the head, in a box of their own that is there only once they are shown. */
function PanelDetails(props: ContentProps): ReactElement | null {
  const { t } = useT();
  const content = contentOf(props, t);
  return content === null ? null : <div className="ro-panel-body">{content}</div>;
}

/**
 * D56, D59: the library state of the head, asked as the panel mounts and again after each change
 * (`version`). Once a save worked the head is the library's at once, as a guess that only lasts
 * until an answer asked after the save comes (code review M2): that answer has the last word.
 */
function useHeadState(fullName: string) {
  const [version, setVersion] = useState(0);
  const [savedAt, setSavedAt] = useState<number | null>(null);
  const { answer, error } = useLibraryState(fullName, version);
  const guess = savedAt !== null && answer !== null && answer.version < savedAt;
  const state =
    answer === null ? null : guess ? { ...answer.state, inLibrary: true } : answer.state;
  return {
    state,
    error,
    refresh: () => {
      setVersion((count) => count + 1);
    },
    /** Call before the refresh the save makes: the answer to that refresh ends the guess. */
    markSaved: () => {
      setSavedAt(version + 1);
    },
  };
}

interface RowsProps {
  readonly fullName: string;
  readonly summary: LibrarySummary | null;
  readonly detailsOpen: boolean;
  readonly onError: (error: MessageKey | null) => void;
}

/** D60, D65: the rows of the panel under its head: the folders and tags, then the note row. */
function PanelRows({ fullName, summary, detailsOpen, onError }: RowsProps): ReactElement | null {
  if (!SHOW_SUMMARY_INLINE) {
    return null;
  }
  return (
    <>
      {hasSummaryRow(summary) ? (
        <div className="ro-summary-row">
          <RepoHeadSummary summary={summary} />
        </div>
      ) : null}
      {hasNoteRow(summary) ? (
        <RepoNoteRow
          fullName={fullName}
          summary={summary}
          detailsOpen={detailsOpen}
          onError={onError}
        />
      ) : null}
    </>
  );
}

export function RepoPagePanel({
  fullName,
  onHide,
  onChanged,
  focusHide = false,
}: RepoPagePanelProps): ReactElement {
  const { t } = useT();
  const panel = useRepoPanel(fullName);
  const [error, setError] = useState<MessageKey | null>(null);
  const head = useHeadState(fullName);
  // Code review M4: "Save in extension" leaves once it worked, so the focus moves to the toggle.
  const [toggle, focusToggleLater] = useFocusReturn<HTMLButtonElement>();
  const changed = () => {
    head.refresh();
    onChanged();
  };
  const onSaved = () => {
    head.markSaved();
    focusToggleLater();
    changed();
    void panel.open({ addTag: true });
  };
  return (
    <div className="ro-page">
      <section className="ro-panel" aria-label={t('inject.panel.label')}>
        <PanelHead
          {...{ fullName, panel, onHide, focusHide, onSaved }}
          state={head.state}
          onError={setError}
          toggleRef={toggle}
        />
        <PanelRows
          fullName={fullName}
          summary={head.state?.summary ?? null}
          detailsOpen={isExpanded(panel.state)}
          onError={setError}
        />
        <span role="status" className="ro-status ro-error">
          {/* The reason of a refused click first, else why the state did not come. */}
          {statusOf(error ?? head.error, t)}
        </span>
        <PanelDetails {...{ fullName, panel, onSaved }} state={head.state} onChanged={changed} />
      </section>
    </div>
  );
}
