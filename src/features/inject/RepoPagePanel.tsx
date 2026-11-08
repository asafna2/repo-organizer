// The panel of a repository page (T7.08, T7.16, T7.24, GitHubInject #4). Closed, it shows the
// summary the page already has (tags, note preview, link count, follow-up, star date, saved
// mark); "Show details" (a trusted event, PRD 3.10) asks for the whole note and the links, and
// opens the tags with "+ Tag", the note with an explicit Save, the links with add and edit title,
// and "Edit in dashboard". A repository outside the library gets "Save in extension" instead.
// Everything that takes something away opens the repository in the dashboard (review M3).
import type { ReactElement, SyntheticEvent } from 'react';
import { useT } from '@/shared/i18n/use-t';
import type { AnnotationDetail, AnnotationSummary } from '@/shared/messaging/protocol-inject';
import { ArrowIcon, ChevronIcon } from '@/shared/ui/icons';
import { repoRoute } from './content-routes';
import { EyeOffIcon } from './inject-icons';
import { useInjectServices, useTrusted } from './inject-services';
import type { PageAction } from './InjectToolbar';
import { RepoPageLinks } from './RepoPageLinks';
import { RepoPageNote } from './RepoPageNote';
import { RepoPageSaved } from './RepoPageSaved';
import { RepoPageTags } from './RepoPageTags';
import { DueMark, StarredDate, SummaryParts } from './SummaryParts';
import { useRepoPanel, type RepoPanel } from './use-repo-panel';
import { useState } from 'react';
import { useFocusOnMount } from '@/shared/hooks/use-focus-return';
import type { MessageKey } from '@/shared/i18n/en';

export interface RepoPagePanelProps {
  readonly fullName: string;
  /** The repository's summary; null when it is not in the library. */
  readonly summary?: AnnotationSummary | null;
  readonly onHide: PageAction;
  /** After a change: the page drops its cached summary of the repository and asks again. */
  readonly onChanged: () => void;
  /** The Hide button takes the lost focus as it mounts (after "Show", code review M4). */
  readonly focusHide?: boolean;
}

interface HeadProps {
  readonly panel: RepoPanel | null;
  readonly onHide: PageAction;
  readonly onError: (error: MessageKey | null) => void;
  readonly focusHide: boolean;
}

function PanelHead({ panel, onHide, onError, focusHide }: HeadProps): ReactElement {
  const { t } = useT();
  const trusted = useTrusted();
  const hideButton = useFocusOnMount<HTMLButtonElement>(focusHide);
  const expanded =
    panel !== null && panel.state.phase !== 'closed' && panel.state.phase !== 'failed';
  const toggle = (event: SyntheticEvent) => {
    if (panel !== null && trusted(event)) {
      if (expanded) {
        panel.close();
      } else {
        void panel.open();
      }
    }
  };
  const hide = async (event: SyntheticEvent) => {
    if (trusted(event)) {
      onError(await onHide());
    }
  };
  return (
    <div className="ro-panel-head">
      <span className="ro-mark" aria-hidden="true" />
      <span className="ro-strong ro-grow">{t('inject.brand')}</span>
      {panel === null ? null : (
        <button
          type="button"
          className="ro-btn"
          data-variant="plain"
          aria-expanded={expanded}
          onClick={toggle}
        >
          {t(expanded ? 'inject.panel.close' : 'inject.panel.open')}
          <ChevronIcon className="ro-icon" />
        </button>
      )}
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

function PanelContent({
  fullName,
  summary,
  panel,
  onChanged,
}: Omit<RepoPagePanelProps, 'onHide'> & { readonly panel: RepoPanel }) {
  const { t } = useT();
  const { state } = panel;
  if (summary === null || summary === undefined) {
    return (
      <RepoPageSaved fullName={fullName} inLibrary={false} saved={false} onChanged={onChanged} />
    );
  }
  if (state.phase === 'open') {
    return (
      <PanelBody fullName={fullName} detail={state.detail} panel={panel} onChanged={onChanged} />
    );
  }
  return (
    <>
      <div className="ro-line">
        <SummaryParts summary={summary} />
      </div>
      {state.phase === 'loading' ? <p className="ro-muted">{t('inject.panel.loading')}</p> : null}
      {state.phase === 'failed' ? <p className="ro-error">{t(state.error)}</p> : null}
    </>
  );
}

export function RepoPagePanel({
  fullName,
  summary = null,
  onHide,
  onChanged,
  focusHide = false,
}: RepoPagePanelProps): ReactElement {
  const { t } = useT();
  const panel = useRepoPanel(fullName);
  const [error, setError] = useState<MessageKey | null>(null);
  return (
    <section className="ro-panel" aria-label={t('inject.panel.label')}>
      <PanelHead
        panel={summary === null ? null : panel}
        onHide={onHide}
        onError={setError}
        focusHide={focusHide}
      />
      <span role="status" className="ro-error">
        {error === null ? null : t(error)}
      </span>
      <PanelContent fullName={fullName} summary={summary} panel={panel} onChanged={onChanged} />
    </section>
  );
}
