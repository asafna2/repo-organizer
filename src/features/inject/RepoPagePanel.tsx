// The panel of a repository page (T7.08, T7.16, T7.24, GitHubInject #4). Round 3, D56 (the user's
// items 16 and 17, which reverse UI security review L-3 on the user's request): closed, it says at
// once whether the repository is in the library and how the viewer's fork stands, in one line of
// a fixed height, so a page script that reads the host's size learns nothing from it (the text
// itself remains findable, PRD 3.10). "Show details" (a trusted event, PRD 3.10) asks
// for the whole note and the links, and opens the tags with "+ Tag", the note with an explicit
// Save, the links with add and edit title, and "Edit in dashboard"; a repository outside the
// library gets "Save in extension" there instead, and once saved the panel shows its details.
// Everything that takes something away opens the repository in the dashboard (review M3).
import { useState, type ReactElement, type RefObject, type SyntheticEvent } from 'react';
import { useFocusOnMount, useFocusReturn } from '@/shared/hooks/use-focus-return';
import type { MessageKey } from '@/shared/i18n/en';
import { useT } from '@/shared/i18n/use-t';
import type { AnnotationDetail, LibraryState } from '@/shared/messaging/protocol-inject';
import { ArrowIcon, ChevronIcon } from '@/shared/ui/icons';
import { repoRoute } from './content-routes';
import { EyeOffIcon } from './inject-icons';
import { useInjectServices, useSeen, useTrusted } from './inject-services';
import type { PageAction } from './InjectToolbar';
import { LibraryStateLine } from './LibraryStateLine';
import { useLibraryState } from './use-library-state';
import { RepoPageLinks } from './RepoPageLinks';
import { RepoPageNote } from './RepoPageNote';
import { RepoPageSaved } from './RepoPageSaved';
import { RepoPageTags } from './RepoPageTags';
import { DueMark, StarredDate } from './SummaryParts';
import { isExpanded, useRepoPanel, type RepoPanel } from './use-repo-panel';

export interface RepoPagePanelProps {
  readonly fullName: string;
  readonly onHide: PageAction;
  /** After a change: the page drops its cached summary of the repository and renders again. */
  readonly onChanged: () => void;
  /** The Hide button takes the lost focus as it mounts (after "Show", code review M4). */
  readonly focusHide?: boolean;
}

interface HeadProps {
  readonly panel: RepoPanel;
  readonly onHide: PageAction;
  readonly onError: (error: MessageKey | null) => void;
  readonly focusHide: boolean;
  readonly toggleRef: RefObject<HTMLButtonElement | null>;
  /** D56: what the closed panel says at once; null until the answer. */
  readonly state: LibraryState | null;
}

/** What the head's two buttons do: open or close the details, and hide the page. */
function useHeadActions({
  panel,
  onHide,
  onError,
}: Pick<HeadProps, 'panel' | 'onHide' | 'onError'>) {
  const trusted = useTrusted();
  // Code review M1: a refused click says why, in the panel's status line.
  const seen = useSeen('repo-page', onError);
  const expanded = isExpanded(panel.state);
  const toggle = (event: SyntheticEvent) => {
    if (expanded && trusted(event)) {
      panel.close();
    } else if (!expanded && seen(event)) {
      // UI security review L-2: the details leave the background only for a host in sight. Code
      // review L8 (round 3): the reason of an earlier refused click leaves with this one.
      onError(null);
      void panel.open();
    }
  };
  const hide = async (event: SyntheticEvent) => {
    if (trusted(event)) {
      onError(await onHide());
    }
  };
  return { expanded, toggle, hide };
}

function PanelHead(props: HeadProps): ReactElement {
  const { panel, onHide, onError, focusHide, toggleRef, state } = props;
  const { t } = useT();
  const { expanded, toggle, hide } = useHeadActions({ panel, onHide, onError });
  const hideButton = useFocusOnMount<HTMLButtonElement>(focusHide);
  // Code review M2 (round 3): the actions are one group, the second line of a narrow head.
  return (
    <div className="ro-panel-head">
      <span className="ro-mark" aria-hidden="true" />
      <span className="ro-strong ro-nowrap ro-brand">{t('inject.brand')}</span>
      <LibraryStateLine state={state} />
      <span className="ro-actions">
        <button
          ref={toggleRef}
          type="button"
          className="ro-btn"
          data-variant="plain"
          aria-expanded={expanded}
          onClick={toggle}
        >
          <span className="ro-label">
            {t(expanded ? 'inject.panel.close' : 'inject.panel.open')}
          </span>
          <ChevronIcon className="ro-icon" />
        </button>
        <button
          ref={hideButton}
          type="button"
          className="ro-btn"
          data-variant="icon"
          aria-label={t('inject.hide')}
          onClick={(event) => void hide(event)}
        >
          <EyeOffIcon />
        </button>
      </span>
    </div>
  );
}

interface BodyProps {
  readonly fullName: string;
  readonly detail: AnnotationDetail;
  readonly panel: RepoPanel;
  readonly onChanged: () => void;
}

function PanelBody({ fullName, detail, panel, onChanged }: BodyProps): ReactElement {
  const { t } = useT();
  const { send } = useInjectServices();
  const trusted = useTrusted();
  const changed = (next: AnnotationDetail) => {
    panel.setDetail(next);
    onChanged();
  };
  const edit = (event: SyntheticEvent) => {
    if (trusted(event)) {
      void send('dashboard/open', { route: repoRoute(fullName) });
    }
  };
  return (
    <>
      <RepoPageTags fullName={fullName} tags={detail.tags} onDetail={changed} />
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
      <button type="button" className="ro-btn" onClick={edit}>
        {t('inject.panel.edit')}
        <ArrowIcon className="ro-forward" />
      </button>
    </>
  );
}

interface ContentProps extends Pick<RepoPagePanelProps, 'fullName' | 'onChanged'> {
  readonly panel: RepoPanel;
  /** After "Save in extension": the details of the repository that is now in the library. */
  readonly onSaved: () => void;
}

function PanelContent({ fullName, panel, onChanged, onSaved }: ContentProps) {
  const { t } = useT();
  const { state } = panel;
  switch (state.phase) {
    case 'closed':
      return null;
    case 'loading':
      return <p className="ro-muted">{t('inject.panel.loading')}</p>;
    case 'failed':
      return <p className="ro-error">{t(state.error)}</p>;
    case 'missing':
      return (
        <RepoPageSaved fullName={fullName} inLibrary={false} saved={false} onChanged={onSaved} />
      );
    case 'open':
      return (
        <PanelBody fullName={fullName} detail={state.detail} panel={panel} onChanged={onChanged} />
      );
  }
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
  // D56: the library state shows at once; a save asks for it again.
  const [version, setVersion] = useState(0);
  const state = useLibraryState(fullName, version);
  // Code review M4: "Save in extension" leaves once it worked, so the focus moves to the toggle.
  const [toggle, focusToggleLater] = useFocusReturn<HTMLButtonElement>();
  const onSaved = () => {
    focusToggleLater();
    setVersion((count) => count + 1);
    onChanged();
    void panel.open();
  };
  return (
    <section className="ro-panel" aria-label={t('inject.panel.label')}>
      <PanelHead {...{ panel, onHide, focusHide, state }} onError={setError} toggleRef={toggle} />
      <span role="status" className="ro-error">
        {error === null ? null : t(error)}
      </span>
      <PanelContent fullName={fullName} panel={panel} onChanged={onChanged} onSaved={onSaved} />
    </section>
  );
}
