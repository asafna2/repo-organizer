// T8.09: the two views of the sync section. On: the status row and its menu, then the alerts of
// the state (GistAlerts.tsx) and the notes to review. Off: the steps of turning it on; a deletion
// the first sync stopped on comes first (its confirmation goes with gist/enable), and right after
// a restore, the notice of SettingsAlerts, whose button opens the steps at the confirmation.
import { useState, type ReactElement } from 'react';
import { useT } from '@/shared/i18n/use-t';
import { BUTTON } from './gist-ui-style';
import { DamagedAlert, MassDeleteAlert, WaitingNotices } from './GistAlerts';
import { GistEnableSteps } from './GistEnableSteps';
import { GistStateNotices } from './GistStateNotices';
import { GistSyncOn } from './GistSyncOn';
import type { GistSync } from './use-gist-sync';

export type GistDialog = 'restore' | 'delete' | 'reset' | null;

export interface GistViewProps {
  readonly gist: GistSync;
  readonly onNavigate: (route: string) => void;
  readonly onDialog: (dialog: GistDialog) => void;
}

function OnAlerts({ gist, onNavigate, onDialog }: GistViewProps): ReactElement | null {
  const { status } = gist;
  if (status === null) {
    return null;
  }
  return (
    <>
      {status.massDelete === null ? null : (
        <MassDeleteAlert
          massDelete={status.massDelete}
          changed={status.lastError?.messageKey === 'errors.gist.confirmChanged'}
          busy={gist.busy !== null}
          error={gist.errors.massDelete ?? null}
          onConfirm={(token) => {
            void gist.confirmMassDelete(token);
          }}
          onRestore={() => {
            onDialog('restore');
          }}
        />
      )}
      {status.lastError?.messageKey === 'errors.gist.incomplete' ? (
        <DamagedAlert
          busy={gist.busy !== null}
          error={gist.errors.damaged ?? null}
          onRetry={() => {
            void gist.syncNow('damaged');
          }}
          onReset={() => {
            onDialog('reset');
          }}
        />
      ) : null}
      <WaitingNotices status={status} onNavigate={onNavigate} />
      <GistStateNotices
        status={status}
        locked={gist.busy !== null}
        onDismiss={() => {
          void gist.dismissNotice();
        }}
      />
    </>
  );
}

export function OnView(props: GistViewProps & { readonly now: number }): ReactElement | null {
  const { gist, onDialog } = props;
  if (gist.status === null) {
    return null;
  }
  return (
    <GistSyncOn
      status={gist.status}
      now={props.now}
      syncing={gist.busy === 'sync'}
      locked={gist.busy !== null}
      error={gist.errors.on ?? null}
      onSyncNow={() => {
        void gist.syncNow();
      }}
      onNavigate={props.onNavigate}
      onRestore={() => {
        onDialog('restore');
      }}
      onDisable={() => {
        void gist.disable();
      }}
      onDelete={() => {
        onDialog('delete');
      }}
      alerts={<OnAlerts {...props} />}
    />
  );
}

function RestoredNotice({ onEnable }: { readonly onEnable: () => void }): ReactElement {
  const { t } = useT();
  return (
    <div className="flex flex-wrap items-center gap-3.5 border-2 border-frame bg-sticker-leaf px-4.5 py-3.5 text-sticker-ink">
      <span role="status">{t('gistUi.restored.body')}</span>
      <span className="flex-auto" />
      <button type="button" onClick={onEnable} className={`${BUTTON} font-bold`}>
        {t('gistUi.restored.enable')}
      </button>
    </div>
  );
}

export function OffView(
  props: GistViewProps & {
    /** Opens the steps at the confirmation (after "Delete and turn on again", UI review M1). */
    readonly startAtConfirm?: boolean;
  },
): ReactElement {
  const { gist, onNavigate, onDialog, startAtConfirm } = props;
  const [atConfirm, setAtConfirm] = useState(startAtConfirm === true);
  const massDelete = gist.status?.massDelete ?? null;
  return (
    <>
      {massDelete === null ? null : (
        <MassDeleteAlert
          massDelete={massDelete}
          changed={gist.status?.lastError?.messageKey === 'errors.gist.confirmChanged'}
          busy={gist.busy !== null}
          error={gist.errors.massDelete ?? null}
          onConfirm={(token) => {
            void gist.enable(token, 'massDelete');
          }}
          onRestore={() => {
            onDialog('restore');
          }}
        />
      )}
      {gist.restored && !atConfirm ? (
        <RestoredNotice
          onEnable={() => {
            setAtConfirm(true);
          }}
        />
      ) : null}
      <GistEnableSteps
        key={atConfirm ? 'confirm' : 'start'}
        initialStep={atConfirm ? 2 : 0}
        focusOnStart={atConfirm}
        busy={gist.busy === 'enable'}
        error={gist.errors.enable ?? null}
        onEnable={() => {
          void gist.enable();
        }}
        onNavigate={onNavigate}
      />
    </>
  );
}
