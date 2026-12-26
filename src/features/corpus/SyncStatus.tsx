// T2.15 (PRD 3.11, Main.dc.html header): the sync status, the free share of the hourly API
// budget (`GET /rate_limit`, resources.core) and the "Sync now" button, which turns into "Stop"
// while a sync runs. Review M4: the visible line is not a live region, since it changes with each
// page and each minute; a separate live region announces only the start, the end and failures.
import type { ReactElement } from 'react';
import { loadStoredClient } from '@/features/auth/stored-client';
import type { GitHubClient } from '@/features/github-api/http-client';
import { freePercent } from '@/features/github-api/rate-budget';
import { useT } from '@/shared/i18n/use-t';
import { CheckIcon, StopIcon, SyncIcon } from '@/shared/ui/icons';
import { useSyncAnnouncement } from './sync-announcement';
import { syncFailed, syncStatusText } from './sync-status-text';
import { useRateBudget } from './use-rate-budget';
import { useSyncStatus, type SyncStatusState } from './use-sync-status';

export interface SyncStatusProps {
  /** The time the relative dates are measured from. */
  readonly now: number;
  /** A client with the stored token, for the budget; the stored token by default. */
  readonly getClient?: () => Promise<GitHubClient | null>;
  /** The state, when the page already follows it (it then makes no requests of its own). */
  readonly sync?: SyncStatusState;
  /** D64: the new look's line at the foot of the sidebar. */
  readonly variant?: 'new';
}

const CLASSES = {
  original: {
    group: 'flex flex-wrap items-center gap-x-2.5 gap-y-2 text-[13.5px]',
    text: 'font-bold',
    budget: 'text-ink2',
    button:
      'inline-flex size-11 flex-none cursor-pointer items-center justify-center border-2 border-frame bg-bg text-ink',
  },
  new: {
    group: 'rn-sync',
    text: 'rn-sync-text',
    budget: 'rn-sync-budget',
    button: 'rn-ib rn-ib-ghost rn-ib-small',
  },
} as const;

/** D64: the new look's dot: green when synced, grey while a sync runs, vermilion after a failure. */
function dotClass(running: boolean, failed: boolean): string {
  if (running) {
    return 'rn-dot rn-dot-busy';
  }
  return failed ? 'rn-dot rn-dot-failed' : 'rn-dot';
}

export function SyncStatus({
  now,
  getClient = loadStoredClient,
  sync,
  variant,
}: SyncStatusProps): ReactElement {
  const classes = CLASSES[variant ?? 'original'];
  const { t, locale } = useT();
  const own = useSyncStatus(sync === undefined);
  const state = sync ?? own;
  const { progress, status, error } = state;
  const running = progress?.phase === 'running' || status?.running === true;
  const refreshKey = running ? 'running' : (progress?.updatedAt ?? 'none');
  const budget = useRateBudget(getClient, refreshKey);
  const input = { progress, status, error, now, t, locale };
  const announcement = useSyncAnnouncement(input);
  const actionName = t(running ? 'sync.cancel' : 'sync.now');

  return (
    <div role="group" aria-label={t('sync.label')} className={classes.group}>
      {variant === 'new' ? (
        <span className={dotClass(running, syncFailed(input))} aria-hidden="true" />
      ) : null}
      {running || variant === 'new' ? null : <CheckIcon />}
      <p className={classes.text}>{syncStatusText(input)}</p>
      <p role="status" className="sr-only">
        {announcement}
      </p>
      {budget === null ? null : (
        <p className={classes.budget}>{t('budget.free', { percent: freePercent(budget) })}</p>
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
        title={actionName}
        className={classes.button}
      >
        {running ? <StopIcon className="size-[18px]" /> : <SyncIcon className="size-[18px]" />}
        <span className="sr-only">{actionName}</span>
      </button>
    </div>
  );
}
