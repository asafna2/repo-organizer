// D62, R7 (A3-Done.dc.html): the last step of the restore. What came back: the stars and
// repositories, read anew by the full sync (its live status while it runs, as on the onboarding's
// sync step), the counts of the backup without its empty kinds (no row when nothing came back,
// review F4, or only kinds the row does not name, review round 2 L5), and the backup on again. When GitHub gave the new token an expiry, the date, and
// that the library reminds a week before.
import type { ReactElement, ReactNode } from 'react';
import { syncDone } from '@/features/auth/first-sync';
import { INTRO, PRIMARY, TITLE } from '@/features/auth/onboarding-style';
import { useAuthStatus } from '@/features/auth/use-auth-status';
import { SyncStatus } from '@/features/corpus/SyncStatus';
import { useSyncStatus, type SyncStatusState } from '@/features/corpus/use-sync-status';
import { useT } from '@/shared/i18n/use-t';
import { formatDayMonth } from '@/shared/time/day-month';
import { useNow } from '@/shared/time/use-now';
import { CalendarIcon, CheckIcon, SyncIcon } from '@/shared/ui/icons';
import { restoredList, type TileCounts } from './restore-counts';

const noClient = () => Promise.resolve(null);

function Row({ done, children }: { readonly done: boolean; readonly children: ReactNode }) {
  return (
    <li className="flex items-start gap-3.5 px-5 py-4.5 not-last:border-b-2 not-last:border-line">
      {done ? (
        <CheckIcon className="mt-1 size-[22px]" />
      ) : (
        <SyncIcon className="mt-1 size-[22px]" />
      )}
      <div className="flex min-w-0 flex-col gap-2">{children}</div>
    </li>
  );
}

function Expiry(): ReactElement | null {
  const { t, locale } = useT();
  const expiresAt = useAuthStatus().profile?.expiresAt;
  if (typeof expiresAt !== 'string') {
    return null;
  }
  return (
    <p className="flex items-start gap-2.5 bg-soft px-4 py-3.5">
      <CalendarIcon className="mt-1 size-5" />
      <span>{t('restore.done.expiry', { date: formatDayMonth(expiresAt, locale) })}</span>
    </p>
  );
}

export interface DoneStepProps {
  readonly counts: TileCounts;
  readonly onDone: () => void;
  /** The sync state, when the caller follows it; the step follows it itself by default. */
  readonly sync?: SyncStatusState | undefined;
}

export function DoneStep({ counts, onDone, sync }: DoneStepProps): ReactElement {
  const { t } = useT();
  const now = useNow();
  const own = useSyncStatus(sync === undefined);
  const state = sync ?? own;
  const read = syncDone(state);
  const restored = restoredList(counts, t);
  return (
    <>
      <div className="flex flex-col gap-2.5">
        <h1 tabIndex={-1} className={TITLE}>
          {t('restore.done.title')}
        </h1>
        <p className={INTRO}>{t('restore.done.intro')}</p>
      </div>
      <ul
        aria-label={t('restore.done.label')}
        className="flex flex-col border-2 border-frame bg-card shadow-[var(--ro-shadow-x)_4px_0_var(--ro-frame)]"
      >
        <Row done={read}>
          <span>{t(read ? 'restore.done.read' : 'restore.done.reading')}</span>
          {read ? null : <SyncStatus now={now} getClient={noClient} sync={state} />}
        </Row>
        {restored === '' ? null : (
          <Row done>
            <span>{t('restore.done.restored', { list: restored })}</span>
          </Row>
        )}
        <Row done>
          <span>{t('restore.done.backupOn')}</span>
        </Row>
      </ul>
      <Expiry />
      <div>
        <button type="button" onClick={onDone} className={PRIMARY}>
          {t('onboarding.sync.open')}
        </button>
      </div>
    </>
  );
}
