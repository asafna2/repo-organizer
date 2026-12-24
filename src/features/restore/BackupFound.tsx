// D62, R6 (A2-Backup.dc.html): step 2 once the backup was found. What it holds, what the click
// does, "Restore everything" (Restoring… while the background takes the gist in) and "Continue
// without restoring", with where the backup can still be restored later. A failed restore stays
// here: the permission help when the token cannot use the gist, else the message in an alert,
// and the restore button can be pressed again. A refusal (review F1) goes to its own view.
import type { ReactElement } from 'react';
import { INTRO, PRIMARY, SECONDARY, TITLE } from '@/features/auth/onboarding-style';
import type { MessageKey } from '@/shared/i18n/en';
import { useT } from '@/shared/i18n/use-t';
import type { RestoreRefusalView } from '@/shared/messaging/protocol-gist';
import { BackupCard } from './BackupCard';
import { PermissionHelp } from './PermissionHelp';
import type { BackupCountsView, FoundBackupView } from './restore-offer';
import { useRestoreRun } from './use-restore-run';

export interface BackupFoundProps {
  readonly backup: FoundBackupView;
  readonly onRestored: (counts: BackupCountsView) => void;
  readonly onSkip: () => void;
  /** Looks for the backup again, after the user gave the token its permission. */
  readonly onRetry: () => void;
  /** The background refused the restore (review F1). */
  readonly onRefused: (reason: RestoreRefusalView) => void;
}

function RestoreFailure(props: {
  readonly error: MessageKey | null;
  readonly onRetry: () => void;
}): ReactElement | null {
  const { t } = useT();
  if (props.error === null) {
    return null;
  }
  if (props.error === 'errors.gist.permission') {
    return <PermissionHelp level={2} onRetry={props.onRetry} />;
  }
  return (
    <p role="alert" className="font-bold text-danger">
      {t(props.error)}
    </p>
  );
}

function WhatHappens(): ReactElement {
  const { t } = useT();
  return (
    <section className="flex flex-col gap-2">
      <h2 className="text-lg font-extrabold">{t('restore.backup.whatTitle')}</h2>
      <ul className="flex list-disc flex-col gap-1 ps-5">
        <li>{t('restore.backup.what.library')}</li>
        <li>{t('restore.backup.what.on')}</li>
      </ul>
    </section>
  );
}

export function BackupFound({
  backup,
  onRestored,
  onSkip,
  onRetry,
  onRefused,
}: BackupFoundProps): ReactElement {
  const { t } = useT();
  const run = useRestoreRun(() => {
    onRestored(backup.counts);
  }, onRefused);
  return (
    <>
      <div className="flex flex-col gap-2.5">
        <h1 tabIndex={-1} className={TITLE}>
          {t('restore.backup.title')}
        </h1>
        <p className={INTRO}>{t('restore.backup.intro')}</p>
      </div>
      <BackupCard backup={backup} />
      <WhatHappens />
      <div className="flex flex-col gap-2.5">
        <div className="flex flex-wrap items-center gap-3">
          <button type="button" disabled={run.running} onClick={run.restore} className={PRIMARY}>
            {t(run.running ? 'restore.backup.restoring' : 'restore.backup.restore')}
          </button>
          <button type="button" onClick={onSkip} className={SECONDARY}>
            {t('restore.backup.skip')}
          </button>
        </div>
        <p className="text-[15px] text-ink2">
          {t('restore.backup.skipHint', { section: t('gistUi.title') })}
        </p>
      </div>
      <RestoreFailure error={run.error} onRetry={onRetry} />
    </>
  );
}
