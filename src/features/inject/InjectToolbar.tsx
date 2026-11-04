// The toolbar of the injected UI (T7.08, GitHubInject #1, #5): the small square mark, how many
// repositories of the page are in the library, "Open dashboard", "Hide" (everything injected on
// this page leaves at once), and on another user's or organization's page "Import from <login>",
// which only opens the dashboard's import route (T7.23: the picker and the confirmation live
// there, security review M3). Every action runs from a trusted event only; a busy answer is shown
// quietly, with no retry. After "Hide" only the small "Show" button stays (design note 5).
import { useState, type ReactElement, type SyntheticEvent } from 'react';
import type { MessageKey } from '@/shared/i18n/en';
import { useT } from '@/shared/i18n/use-t';
import { ArrowIcon } from '@/shared/ui/icons';
import { ownerImportRoute } from './content-routes';
import { EyeOffIcon } from './inject-icons';
import { useInjectServices, useTrusted } from './inject-services';

/** Hides or shows the page; resolves to an error message key, or null when it worked. */
export type PageAction = () => Promise<MessageKey | null>;

export interface InjectToolbarProps {
  /** How many repositories of a list page are in the library; none on an owner page. */
  readonly count?: number | undefined;
  /** The owner of an owner page (FR-19): the page's own login, never the viewer's. */
  readonly owner?: string | undefined;
  readonly onHide: PageAction;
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
  return <span className="ro-muted">{text}</span>;
}

export function InjectToolbar({ count, owner, onHide }: InjectToolbarProps): ReactElement {
  const { t } = useT();
  const { status, setError } = useStatus();
  return (
    <div className="ro-toolbar" role="region" aria-label={t('inject.toolbar.label')}>
      <span className="ro-mark" aria-hidden="true" />
      <span className="ro-strong">{t('inject.brand')}</span>
      {count === undefined ? null : <CountText count={count} />}
      {status}
      <span className="ro-grow" />
      <ToolbarActions owner={owner} onHide={onHide} onError={setError} />
    </div>
  );
}

interface ToolbarActionsProps {
  readonly owner: string | undefined;
  readonly onHide: PageAction;
  readonly onError: (error: MessageKey | null) => void;
}

function ToolbarActions({ owner, onHide, onError }: ToolbarActionsProps): ReactElement {
  const { t } = useT();
  const { send } = useInjectServices();
  const trusted = useTrusted();
  const open = async (route: string, event: SyntheticEvent) => {
    if (trusted(event)) {
      const answer = await send('dashboard/open', { route });
      onError(answer.success ? null : answer.error);
    }
  };
  const hide = async (event: SyntheticEvent) => {
    if (trusted(event)) {
      onError(await onHide());
    }
  };
  return (
    <>
      {owner === undefined ? null : (
        <button
          type="button"
          className="ro-btn"
          onClick={(event) => void open(ownerImportRoute(owner), event)}
        >
          {t('inject.owner.import', { login: owner })}
        </button>
      )}
      <button
        type="button"
        className="ro-btn"
        data-variant="link"
        onClick={(event) => void open('#/', event)}
      >
        {t('inject.toolbar.open')}
        <ArrowIcon className="ro-forward" />
      </button>
      <button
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
}

/** What stays of a hidden page: one small button that shows everything again. */
export function InjectShowButton({ onShow }: InjectShowButtonProps): ReactElement {
  const { t } = useT();
  const trusted = useTrusted();
  const { status, setError } = useStatus();
  const show = async (event: SyntheticEvent) => {
    if (trusted(event)) {
      setError(await onShow());
    }
  };
  return (
    <div className="ro-line">
      <button type="button" className="ro-btn ro-show" onClick={(event) => void show(event)}>
        <span className="ro-mark" aria-hidden="true" />
        {t('inject.show')}
      </button>
      {status}
    </div>
  );
}
