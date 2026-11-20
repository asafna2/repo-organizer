// T8.09 (FR-13, PRD 3.7): the "Sync between devices" section of the settings, as in the approved
// mockups. While sync is off it shows the three steps of turning it on (GistEnableSteps.tsx);
// while it is on, the status row with its menu, the notes to review, and the alerts.
import { useId, type ReactElement } from 'react';
import { useT } from '@/shared/i18n/use-t';
import { useNow } from '@/shared/time/use-now';
import { GistEnableSteps } from './GistEnableSteps';
import { GistStatusRow } from './GistStatusRow';
import { useGistSync } from './use-gist-sync';

export interface GistSyncSectionProps {
  /** The time relative dates are measured from. */
  readonly now?: number;
  readonly onNavigate: (route: string) => void;
}

export function GistSyncSection({ now: given, onNavigate }: GistSyncSectionProps): ReactElement {
  const ticking = useNow();
  const now = given ?? ticking;
  const { t } = useT();
  const titleId = useId();
  const gist = useGistSync();
  const { status } = gist;
  return (
    <section aria-labelledby={titleId} className="flex flex-col gap-6">
      <h2 id={titleId} className="font-display text-[26px]">
        {t('gistUi.title')}
      </h2>
      {status === null ? null : status.enabled ? (
        <GistStatusRow
          status={status}
          now={now}
          busy={gist.busy === 'sync'}
          onSyncNow={() => {
            void gist.syncNow();
          }}
        />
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
