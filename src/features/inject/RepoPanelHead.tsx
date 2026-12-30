// The head of a repository page's panel (T7.08, D56, D59): one row of a fixed height whatever it
// says (inject-styles.ts), so its size never tells a page script what the library holds (D60: the
// note row under it does tell whether the repository has a note or links, as the user accepted).
// D59 (try-out 2026-11-12, the user's choice): in the library, the active state chip, the folders
// and tags (RepoHeadSummary.tsx; D60: the note has its own row under the head, RepoNoteRow.tsx),
// "Edit in dashboard", "Show details" and Hide; outside it, "Not in your library", "Save in
// extension" and Hide, with no details to show. Until the state answers (or when it was refused)
// the head keeps "Show details", whose details offer the save themselves, so nothing is ever
// locked away; and while the details are open the toggle stays, so they can always be closed,
// with no second "Save in extension" (code review M1). The three places of the actions are fixed,
// so Hide never remounts or loses its focus (L2). "Show details", "Save in extension" and, while
// the details are closed, "Edit in dashboard" (security review R5-L1) act on a trusted click on a
// host in sight (UI security review L-2); Hide, and the dashboard from open details, on a trusted
// click. D65 (2026-12-30, the maintainer: the panel can hardly be seen): the head draws the
// extension's brand mark, and its main action is light blue (`primary`): "Save in extension"
// outside the library, "Show details" in it and while the state is unknown; "Edit in dashboard"
// and "Hide details" are framed (`secondary`). The folders and tags left the head for a row of
// their own under it (RepoPagePanel.tsx), so the state has the whole line.
import type { ReactElement, RefObject, SyntheticEvent } from 'react';
import { useFocusOnMount } from '@/shared/hooks/use-focus-return';
import type { MessageKey } from '@/shared/i18n/en';
import { useT } from '@/shared/i18n/use-t';
import type { LibraryState } from '@/shared/messaging/protocol-inject';
import { ArrowIcon, BookmarkIcon, ChevronIcon } from '@/shared/ui/icons';
import { repoRoute } from './content-routes';
import { EyeOffIcon, PanelBrandMark } from './inject-icons';
import { useInjectServices, useSeen, useTrusted } from './inject-services';
import type { PageAction } from './InjectToolbar';
import { LibraryStateLine } from './LibraryStateLine';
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
      data-variant={expanded ? 'secondary' : 'primary'}
      aria-expanded={expanded}
      onClick={toggle}
    >
      <span className="ro-label">{t(expanded ? 'inject.panel.close' : 'inject.panel.open')}</span>
      <ChevronIcon className="ro-icon" />
    </button>
  );
}

/**
 * Security review R5-L1: from the closed head, a click on a host in sight only (the closed panel
 * fits the window); from open details, which may be taller than the window, a trusted click.
 */
function EditInDashboard({ fullName, panel, onError }: PanelHeadProps): ReactElement {
  const { t } = useT();
  const { send } = useInjectServices();
  const trusted = useTrusted();
  const seen = useSeen('repo-page', onError);
  const gate = isExpanded(panel.state) ? trusted : seen;
  const edit = async (event: SyntheticEvent) => {
    if (gate(event)) {
      const answer = await send('dashboard/open', { route: repoRoute(fullName) });
      onError(answer.success ? null : answer.error);
    }
  };
  return (
    <button
      type="button"
      className="ro-btn"
      data-variant="secondary"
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

/** The first action: "Edit in dashboard" in the library, "Save in extension" outside it. */
function primaryOf(props: PanelHeadProps): ReactElement | null {
  const { state, panel } = props;
  if (state === null) {
    return null;
  }
  if (state.inLibrary) {
    return <EditInDashboard {...props} />;
  }
  // M1: open details of a repository outside the library offer the save themselves.
  return isExpanded(panel.state) ? null : <SaveButton {...props} />;
}

/**
 * The actions of the head (see the file comment), each in a place of its own: the primary one,
 * the toggle, Hide. M1: the toggle is there unless the repository is known to be outside the
 * library and the details are closed.
 */
function HeadActions(props: PanelHeadProps): ReactElement {
  const { state, panel } = props;
  const toggle = state === null || state.inLibrary || isExpanded(panel.state);
  return (
    <>
      {primaryOf(props)}
      {toggle ? <DetailsToggle {...props} /> : null}
      <HideButton {...props} />
    </>
  );
}

export function PanelHead(props: PanelHeadProps): ReactElement {
  const { t } = useT();
  // Code review M2 (round 3): the actions are one group, the second line of a narrow head.
  return (
    <div className="ro-panel-head">
      <PanelBrandMark />
      <span className="ro-strong ro-nowrap ro-brand">{t('inject.brand')}</span>
      <span className="ro-info">
        <LibraryStateLine state={props.state} />
      </span>
      <span className="ro-actions">
        <HeadActions {...props} />
      </span>
    </div>
  );
}
