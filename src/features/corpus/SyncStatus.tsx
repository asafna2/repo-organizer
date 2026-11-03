// T2.15 (PRD 3.11, Main.dc.html header): the sync status, the free share of the hourly API
// budget (`GET /rate_limit`, resources.core) and the "Sync now" button, which turns into "Stop"
// while a sync runs. The text is a live status region, so screen readers hear the progress.
import type { ReactElement } from 'react';
import { loadStoredClient } from '@/features/auth/stored-client';
import type { GitHubClient } from '@/features/github-api/http-client';
import { freePercent } from '@/features/github-api/rate-budget';
import { useT } from '@/shared/i18n/use-t';
import { CheckIcon, StopIcon, SyncIcon } from '@/shared/ui/icons';
import { syncStatusText } from './sync-status-text';
import { useRateBudget } from './use-rate-budget';
import { useSyncStatus, type SyncStatusState } from './use-sync-status';

export interface SyncStatusProps {
  /** The time the relative dates are measured from. */
  readonly now: number;
  /** A client with the stored token, for the budget; the stored token by default. */
  readonly getClient?: () => Promise<GitHubClient | null>;
  /** The state, when the page already follows it (it then makes no requests of its own). */
  readonly sync?: SyncStatusState;
}

const ICON_BUTTON =
  'inline-flex size-11 flex-none cursor-pointer items-center justify-center border-2 border-frame bg-bg text-ink';

export function SyncStatus({
  now,
  getClient = loadStoredClient,
  sync,
}: SyncStatusProps): ReactElement {
  const { t, locale } = useT();
  const own = useSyncStatus(sync === undefined);
  const state = sync ?? own;
  const { progress, status, error } = state;
  const running = progress?.phase === 'running' || status?.running === true;
  const refreshKey = running ? 'running' : (progress?.updatedAt ?? 'none');
  const budget = useRateBudget(getClient, refreshKey);
  const text = syncStatusText({ progress, status, error, now, t, locale });

  return (
    <div className="flex flex-wrap items-center gap-x-2.5 gap-y-2 text-[13.5px]">
      {running ? null : <CheckIcon />}
      <p role="status" className="font-bold">
        {text}
      </p>
      {budget === null ? null : (
        <p className="text-ink2">{t('budget.free', { percent: freePercent(budget) })}</p>
      )}
      <button
        type="button"
        onClick={() => {
          if (running) {
            state.cancel();
          } else {
            state.start('full');
          }
        }}
        className={ICON_BUTTON}
      >
        {running ? <StopIcon className="size-[18px]" /> : <SyncIcon className="size-[18px]" />}
        <span className="sr-only">{t(running ? 'sync.cancel' : 'sync.now')}</span>
      </button>
    </div>
  );
}
