// T8.09 (FR-13, PRD 3.7): the "Sync between devices" section of the settings, as in the approved
// mockups. While sync is off it shows the three steps of turning it on; while it is on, the
// status row with its menu, the alerts and the notes to review (GistSyncViews.tsx). The dialogs
// of the menu and of the alerts open here.
import { useId, useState, type ReactElement } from 'react';
import { useT } from '@/shared/i18n/use-t';
import { useNow } from '@/shared/time/use-now';
import { BUTTON } from './gist-ui-style';
import { ActionError, DeleteGistDialog, RestoreBackupDialog } from './GistDialogs';
import { OffView, OnView, type GistDialog } from './GistSyncViews';
import { useGistSync, type GistSync } from './use-gist-sync';

export interface GistSyncSectionProps {
  /** The time relative dates are measured from. */
  readonly now?: number;
  readonly onNavigate: (route: string) => void;
}

/** The state before it comes (UI review M4): loading, or why it failed with "Try again". */
function StatusLoad({ gist }: { readonly gist: GistSync }): ReactElement {
  const { t } = useT();
  return gist.statusError === null ? (
    <p>{t('gistUi.loading')}</p>
  ) : (
    <div className="flex flex-wrap items-center gap-3">
      <ActionError error={gist.statusError} />
      <button type="button" onClick={gist.refresh} className={BUTTON}>
        {t('gistUi.retry')}
      </button>
    </div>
  );
}

export function GistSyncSection({ now: given, onNavigate }: GistSyncSectionProps): ReactElement {
  const ticking = useNow();
  const now = given ?? ticking;
  const { t } = useT();
  const titleId = useId();
  const gist = useGistSync();
  const [dialog, setDialog] = useState<GistDialog>(null);
  const [reEnable, setReEnable] = useState(false);
  const { status } = gist;
  const close = () => {
    setDialog(null);
  };
  return (
    <section aria-labelledby={titleId} className="flex flex-col gap-6">
      <h2 id={titleId} className="font-display text-[26px]">
        {t('gistUi.title')}
      </h2>
      {status === null ? (
        <StatusLoad gist={gist} />
      ) : status.enabled ? (
        <OnView gist={gist} now={now} onNavigate={onNavigate} onDialog={setDialog} />
      ) : (
        <OffView
          gist={gist}
          onNavigate={onNavigate}
          onDialog={setDialog}
          startAtConfirm={reEnable}
        />
      )}
      {dialog === 'restore' ? <RestoreBackupDialog gist={gist} onClose={close} /> : null}
      {dialog === 'delete' ? <DeleteGistDialog gist={gist} onClose={close} /> : null}
      {dialog === 'reset' ? (
        <DeleteGistDialog
          gist={gist}
          onClose={close}
          onDeleted={() => {
            setReEnable(true);
          }}
        />
      ) : null}
    </section>
  );
}
