// T8.09 (FR-13, PRD 3.7): the "Sync between devices" section of the settings, as in the approved
// mockups. While sync is off it shows the three steps of turning it on (GistEnableSteps.tsx);
// while it is on, the status row with its menu, the notes to review, and the alerts.
import { useId, useState, type ReactElement } from 'react';
import { useT } from '@/shared/i18n/use-t';
import { useNow } from '@/shared/time/use-now';
import { GistEnableSteps } from './GistEnableSteps';
import { GistSyncOn } from './GistSyncOn';
import { useGistSync, type GistSync } from './use-gist-sync';

export interface GistSyncSectionProps {
  /** The time relative dates are measured from. */
  readonly now?: number;
  readonly onNavigate: (route: string) => void;
}

export type GistDialog = 'restore' | 'delete' | null;

function OnView(props: {
  readonly gist: GistSync;
  readonly now: number;
  readonly onNavigate: (route: string) => void;
  readonly onDialog: (dialog: GistDialog) => void;
}): ReactElement | null {
  const { gist } = props;
  if (gist.status === null) {
    return null;
  }
  return (
    <GistSyncOn
      status={gist.status}
      now={props.now}
      syncing={gist.busy === 'sync'}
      onSyncNow={() => {
        void gist.syncNow();
      }}
      onNavigate={props.onNavigate}
      onRestore={() => {
        props.onDialog('restore');
      }}
      onDisable={() => {
        void gist.disable();
      }}
      onDelete={() => {
        props.onDialog('delete');
      }}
    />
  );
}

export function GistSyncSection({ now: given, onNavigate }: GistSyncSectionProps): ReactElement {
  const ticking = useNow();
  const now = given ?? ticking;
  const { t } = useT();
  const titleId = useId();
  const gist = useGistSync();
  const [, setDialog] = useState<GistDialog>(null);
  const { status } = gist;
  return (
    <section aria-labelledby={titleId} className="flex flex-col gap-6">
      <h2 id={titleId} className="font-display text-[26px]">
        {t('gistUi.title')}
      </h2>
      {status === null ? null : status.enabled ? (
        <OnView gist={gist} now={now} onNavigate={onNavigate} onDialog={setDialog} />
      ) : (
        <GistEnableSteps
          busy={gist.busy === 'enable'}
          error={gist.error}
          onEnable={() => {
            void gist.enable();
          }}
          onNavigate={onNavigate}
        />
      )}
    </section>
  );
}
