// The head of a repository page's panel (T7.08, D56, D59): one row of a fixed height whatever it
// says (inject-styles.ts), so the host's box never tells a page script what the library holds.
// D59 (try-out 2026-11-12, the user's choice): in the library, the active state chip, the
// folders and tags and "Has a note" (RepoHeadSummary.tsx), "Edit in dashboard", "Show details"
// and Hide; outside it, "Not in your library", "Save in extension" and Hide, with no details to
// show. Until the state answers (or when it was refused) the head keeps "Show details", whose
// details offer the save themselves, so nothing is ever locked away. "Show details" and "Save in
// extension" act on a trusted click on a host in sight (UI security review L-2); the dashboard
// and Hide on a trusted click.
import type { ReactElement, RefObject, SyntheticEvent } from 'react';
import { useFocusOnMount } from '@/shared/hooks/use-focus-return';
import type { MessageKey } from '@/shared/i18n/en';
import { useT } from '@/shared/i18n/use-t';
import type { LibraryState } from '@/shared/messaging/protocol-inject';
import { ArrowIcon, BookmarkIcon, ChevronIcon } from '@/shared/ui/icons';
import { repoRoute } from './content-routes';
import { EyeOffIcon } from './inject-icons';
import { useInjectServices, useSeen, useTrusted } from './inject-services';
import type { PageAction } from './InjectToolbar';
import { LibraryStateLine } from './LibraryStateLine';
import { RepoHeadSummary, SHOW_SUMMARY_INLINE } from './RepoHeadSummary';
import { useSaveInExtension } from './RepoPageSaved';
import { isExpanded, type RepoPanel } from './use-repo-panel';

export interface PanelHeadProps {
  readonly fullName: string;
  readonly panel: RepoPanel;
  /** D56, D59: what the head says at once; null until the answer, or after a refused one. */
  readonly state: LibraryState | null;
  readonly onHide: PageAction;
  readonly onError: (error: MessageKey | null) => void;
  /** After "Save in extension" worked. */
  readonly onSaved: () => void;
  readonly focusHide: boolean;
  readonly toggleRef: RefObject<HTMLButtonElement | null>;
}

function DetailsToggle({ panel, onError, toggleRef }: PanelHeadProps): ReactElement {
  const { t } = useT();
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
  return (
    <button
      ref={toggleRef}
      type="button"
      className="ro-btn"
      data-variant="plain"
      aria-expanded={expanded}
      onClick={toggle}
    >
      <span className="ro-label">{t(expanded ? 'inject.panel.close' : 'inject.panel.open')}</span>
      <ChevronIcon className="ro-icon" />
    </button>
  );
}

function EditInDashboard({ fullName, onError }: PanelHeadProps): ReactElement {
  const { t } = useT();
  const { send } = useInjectServices();
  const trusted = useTrusted();
  const edit = async (event: SyntheticEvent) => {
    if (trusted(event)) {
      const answer = await send('dashboard/open', { route: repoRoute(fullName) });
      onError(answer.success ? null : answer.error);
    }
  };
  return (
    <button
      type="button"
      className="ro-btn"
      data-variant="primary"
      onClick={(event) => void edit(event)}
    >
      <span className="ro-label">{t('inject.panel.edit')}</span>
      <ArrowIcon className="ro-forward" />
    </button>
  );
}

function SaveButton({ fullName, onSaved, onError }: PanelHeadProps): ReactElement {
  const { t } = useT();
  const save = useSaveInExtension(fullName, onSaved, onError);
  return (
    <button
      type="button"
      className="ro-btn"
      data-variant="primary"
      onClick={(event) => void save(event)}
    >
      <BookmarkIcon className="ro-icon" />
      <span className="ro-label">{t('inject.saved.add')}</span>
    </button>
  );
}

function HideButton({ onHide, onError, focusHide }: PanelHeadProps): ReactElement {
  const { t } = useT();
  const trusted = useTrusted();
  const button = useFocusOnMount<HTMLButtonElement>(focusHide);
  const hide = async (event: SyntheticEvent) => {
    if (trusted(event)) {
      onError(await onHide());
    }
  };
  return (
    <button
      ref={button}
      type="button"
      className="ro-btn"
      data-variant="icon"
      aria-label={t('inject.hide')}
      onClick={(event) => void hide(event)}
    >
      <EyeOffIcon />
    </button>
  );
}

/** The actions of the head, by what the library holds (see the file comment). */
function HeadActions(props: PanelHeadProps): ReactElement {
  const { state } = props;
  if (state !== null && !state.inLibrary) {
    return (
      <>
        <SaveButton {...props} />
        <HideButton {...props} />
      </>
    );
  }
  return (
    <>
      {state === null ? null : <EditInDashboard {...props} />}
      <DetailsToggle {...props} />
      <HideButton {...props} />
    </>
  );
}

export function PanelHead(props: PanelHeadProps): ReactElement {
  const { t } = useT();
  const { state } = props;
  // Code review M2 (round 3): the actions are one group, the second line of a narrow head.
  return (
    <div className="ro-panel-head">
      <span className="ro-mark" aria-hidden="true" />
      <span className="ro-strong ro-nowrap ro-brand">{t('inject.brand')}</span>
      <span className="ro-info">
        <LibraryStateLine state={state} />
        {SHOW_SUMMARY_INLINE && state !== null && state.summary !== null ? (
          <RepoHeadSummary summary={state.summary} />
        ) : null}
      </span>
      <span className="ro-actions">
        <HeadActions {...props} />
      </span>
    </div>
  );
}
