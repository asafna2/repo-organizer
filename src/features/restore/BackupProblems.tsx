// D62, R6: step 2 without a backup to show. Looking for it (a polite live region), no backup on
// the token's account (maybe the token lacks the Gists permission, so the steps to add it), the
// token refused to read it (Alerts.dc.html item 4), or any other failure. Each can look again;
// each leads on to the library, where the full sync already runs. Review F1: a device that holds
// data of its own does not restore from here; the settings can turn the backup on.
import type { ReactElement } from 'react';
import { INTRO, PRIMARY, SECONDARY, TITLE } from '@/features/auth/onboarding-style';
import type { MessageKey } from '@/shared/i18n/en';
import { useT } from '@/shared/i18n/use-t';
import { PermissionHelp, PermissionSteps } from './PermissionHelp';
import { TokenPageLink } from './restore-parts';

export interface ProblemProps {
  readonly onRetry: () => void;
  readonly onSkip: () => void;
}

export function Searching(): ReactElement {
  const { t } = useT();
  return (
    <div role="status">
      <h1 tabIndex={-1} className={TITLE}>
        {t('restore.backup.searching')}
      </h1>
    </div>
  );
}

export function NotEmpty(props: {
  readonly onOpenSettings: () => void;
  readonly onSkip: () => void;
}): ReactElement {
  const { t } = useT();
  return (
    <>
      <div className="flex flex-col gap-2.5">
        <h1 tabIndex={-1} className={TITLE}>
          {t('restore.backup.notEmptyTitle')}
        </h1>
        <p className={INTRO}>{t('restore.backup.notEmpty', { section: t('gistUi.title') })}</p>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" onClick={props.onOpenSettings} className={PRIMARY}>
          {t('restore.backup.openSettings')}
        </button>
        <button type="button" onClick={props.onSkip} className={SECONDARY}>
          {t('onboarding.sync.open')}
        </button>
      </div>
    </>
  );
}

export function NoBackup({ onRetry, onSkip }: ProblemProps): ReactElement {
  const { t } = useT();
  return (
    <>
      <div className="flex flex-col gap-2.5">
        <h1 tabIndex={-1} className={TITLE}>
          {t('restore.none.title')}
        </h1>
        <p className={INTRO}>{t('restore.none.body')}</p>
      </div>
      <PermissionSteps />
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" onClick={onRetry} className={PRIMARY}>
          {t('restore.backup.retry')}
        </button>
        <TokenPageLink />
        <button type="button" onClick={onSkip} className={SECONDARY}>
          {t('onboarding.sync.open')}
        </button>
      </div>
    </>
  );
}

export function ProbeFailed({
  error,
  onRetry,
  onSkip,
}: ProblemProps & { readonly error: MessageKey }): ReactElement {
  const { t } = useT();
  const skip = (
    <div>
      <button type="button" onClick={onSkip} className={SECONDARY}>
        {t('restore.backup.skip')}
      </button>
    </div>
  );
  if (error === 'errors.gist.permission') {
    return (
      <>
        <PermissionHelp level={1} onRetry={onRetry} />
        {skip}
      </>
    );
  }
  return (
    <>
      <div className="flex flex-col gap-2.5">
        <h1 tabIndex={-1} className={TITLE}>
          {t('restore.backup.failedTitle')}
        </h1>
        <p role="alert" className="font-bold text-danger">
          {t(error)}
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" onClick={onRetry} className={PRIMARY}>
          {t('restore.backup.retry')}
        </button>
        {skip}
      </div>
    </>
  );
}
