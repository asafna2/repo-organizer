// The toolbar of the injected UI (T7.08, GitHubInject #1, #5): the small square mark, how many
// repositories of the page are in the library, "Open dashboard", "Hide" (everything injected on
// this page leaves at once), and on another user's or organization's page "In your library: N of
// M" (D56) with "Add the missing from <login>", which only opens the dashboard's import route
// (T7.23: the picker and the confirmation live there, security review M3), and which reads the
// same whatever N and M are. Every action runs from a trusted event only; a busy answer is shown
// quietly, with no retry. After "Hide" only the small "Show" button stays (design note 5). Code
// review M4: after Hide the Show button takes the focus, and after Show the Hide button; only
// those clicks set `focus`, so a navigation render never takes the focus from GitHub.
import { useState, type ReactElement, type SyntheticEvent } from 'react';
import { useFocusOnMount } from '@/shared/hooks/use-focus-return';
import type { MessageKey } from '@/shared/i18n/en';
import { useT } from '@/shared/i18n/use-t';
import { ArrowIcon } from '@/shared/ui/icons';
import { ownerImportRoute } from './content-routes';
import { EyeOffIcon } from './inject-icons';
import { useInjectServices, useSeen, useTrusted } from './inject-services';
import { OwnerCountLine } from './LibraryStateLine';
import { useOwnerCount } from './use-library-state';

/** Hides or shows the page; resolves to an error message key, or null when it worked. */
export type PageAction = () => Promise<MessageKey | null>;

export interface InjectToolbarProps {
  /** How many repositories of a list page are in the library; none on an owner page. */
  readonly count?: number | undefined;
  /** The owner of an owner page (FR-19): the page's own login, never the viewer's. */
  readonly owner?: string | undefined;
  readonly onHide: PageAction;
  /** The Hide button takes the lost focus as it mounts (after "Show", code review M4). */
  readonly focusHide?: boolean;
}

function useStatus() {
  const [error, setError] = useState<MessageKey | null>(null);
  const { t } = useT();
  const status = (
    <span role="status" className="ro-error">
      {error === null ? null : t(error)}
    </span>
  );
  return { status, setError };
}

function CountText({ count }: { readonly count: number }): ReactElement {
  const { t } = useT();
  const text = count === 0 ? t('inject.toolbar.none') : t('inject.toolbar.inLibrary', { count });
  return <span className="ro-state ro-muted">{text}</span>;
}

/**
 * D56 (the user's item 16): "In your library: N of M" on another user's or org's page. Code review
 * L2 (round 3): keyed by the owner, so a move to another owner's page starts from an empty line.
 */
function OwnerCount({ owner }: { readonly owner: string }): ReactElement {
  return <OwnerCountLine count={useOwnerCount(owner)} />;
}

/**
 * Round 3, D56: the bar keeps one line of a fixed height, whatever it says; the status of a
 * request (an error after a click) shows under it.
 */
export function InjectToolbar(props: InjectToolbarProps): ReactElement {
  const { t } = useT();
  const { status, setError } = useStatus();
  return (
    <div role="region" aria-label={t('inject.toolbar.label')}>
      <div className="ro-toolbar">
        <span className="ro-mark" aria-hidden="true" />
        <span className="ro-strong ro-nowrap ro-brand">{t('inject.brand')}</span>
        {props.count === undefined ? null : <CountText count={props.count} />}
        {props.owner === undefined ? null : <OwnerCount key={props.owner} owner={props.owner} />}
        {/* Code review M2 (round 3): one group, the second line of a narrow bar. */}
        <span className="ro-actions">
          <ToolbarActions {...props} onError={setError} />
        </span>
      </div>
      {status}
    </div>
  );
}

interface ToolbarActionsProps extends InjectToolbarProps {
  readonly onError: (error: MessageKey | null) => void;
}

/** Opening the dashboard (behind `gate`) and hiding the page, from trusted events only. */
function useToolbarActions({ onHide, onError }: ToolbarActionsProps) {
  const { send } = useInjectServices();
  const trusted = useTrusted();
  const open = async (route: string, event: SyntheticEvent, gate = trusted) => {
    if (gate(event)) {
      const answer = await send('dashboard/open', { route });
      onError(answer.success ? null : answer.error);
    }
  };
  const hide = async (event: SyntheticEvent) => {
    if (trusted(event)) {
      onError(await onHide());
    }
  };
  return { open, hide };
}

/** UI security review L-2: the import spends the token, so it acts only on a host in sight. */
function ToolbarActions(props: ToolbarActionsProps): ReactElement {
  const { owner } = props;
  const { t } = useT();
  const seen = useSeen('owner-page', props.onError);
  const { open, hide } = useToolbarActions(props);
  const hideButton = useFocusOnMount<HTMLButtonElement>(props.focusHide === true);
  return (
    <>
      {owner === undefined ? null : (
        <button
          type="button"
          className="ro-btn"
          onClick={(event) => void open(ownerImportRoute(owner), event, seen)}
        >
          <span className="ro-label">{t('inject.owner.import', { login: owner })}</span>
        </button>
      )}
      <button
        type="button"
        className="ro-btn"
        data-variant="link"
        onClick={(event) => void open('#/', event)}
      >
        <span className="ro-label">{t('inject.toolbar.open')}</span>
        <ArrowIcon className="ro-forward" />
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
    </>
  );
}

export interface InjectShowButtonProps {
  readonly onShow: PageAction;
  /** Takes the lost focus as it mounts (after "Hide", code review M4). */
  readonly focus?: boolean;
}

/** What stays of a hidden page: one small button that shows everything again. */
export function InjectShowButton({ onShow, focus = false }: InjectShowButtonProps): ReactElement {
  const { t } = useT();
  const trusted = useTrusted();
  const { status, setError } = useStatus();
  const button = useFocusOnMount<HTMLButtonElement>(focus);
  const show = async (event: SyntheticEvent) => {
    if (trusted(event)) {
      setError(await onShow());
    }
  };
  return (
    <div className="ro-line">
      <button
        ref={button}
        type="button"
        className="ro-btn ro-show"
        onClick={(event) => void show(event)}
      >
        <span className="ro-mark" aria-hidden="true" />
        {t('inject.show')}
      </button>
      {status}
    </div>
  );
}
