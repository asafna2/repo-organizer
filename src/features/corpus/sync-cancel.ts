// Runs that no request is in flight for. Cancel (review M6): a run that waits for a rate limit
// reset, or one that a stopped service worker left behind, has no abort controller to signal.
// Under the sync lock, the unfinished runs are abandoned like a cancel during a request would (no
// removals are marked), `sync:resume` is cleared, and the dashboard sees an idle sync. Leftovers
// (review L2): a state or a progress a stopped worker left `running` is settled to idle.
import type { Logger } from '@/shared/logger';
import type { Clock } from '@/shared/time/clock';
import { CORPUS_SOURCES, isUnfinished } from './corpus-sync';
import { ALARM_RESUME, type AlarmsApi } from './sync-alarms';
import type { SyncLock } from './sync-lock';
import type { ProgressReporter } from './sync-progress';
import { CLEARED_RUN } from './sync-run';
import type { SyncStateStore } from './sync-state-store';

export interface IdleCancelDeps {
  readonly lock: SyncLock;
  readonly states: SyncStateStore;
  readonly alarms: AlarmsApi;
  readonly progress: ProgressReporter;
  readonly clock: Clock;
  readonly log: Logger;
}

async function publishIdle(deps: IdleCancelDeps): Promise<void> {
  const last = await deps.progress.read();
  if (last !== null && last.phase !== 'idle') {
    const updatedAt = new Date(deps.clock.now()).toISOString();
    await deps.progress.report({ ...last, phase: 'idle', updatedAt, error: null, retryAt: null });
  }
}

/**
 * Under the lock, so never while a run is going on: a state left `running` becomes idle (a full
 * run keeps its checkpoint for `sync:resume`; an incremental one is dropped), and so does a
 * progress left `running`.
 */
export async function settleLeftovers(deps: IdleCancelDeps): Promise<void> {
  try {
    await deps.lock.runExclusive(async () => {
      const left = (await deps.states.loadMany(CORPUS_SOURCES)).filter(
        (state) => state.phase === 'running',
      );
      await Promise.all(
        left.map((state) =>
          deps.states.save(
            isUnfinished(state) ? { ...state, phase: 'idle' } : { ...state, ...CLEARED_RUN },
          ),
        ),
      );
      const last = await deps.progress.read();
      if (last?.phase === 'running') {
        const updatedAt = new Date(deps.clock.now()).toISOString();
        await deps.progress.report({ ...last, phase: 'idle', updatedAt });
      }
    });
  } catch {
    deps.log.error('The runs a stopped worker left could not be settled.');
  }
}

/** Abandons the unfinished runs; true when there was one. False while another run holds the lock. */
export async function abandonUnfinished(deps: IdleCancelDeps): Promise<boolean> {
  try {
    const outcome = await deps.lock.runExclusive(async () => {
      const open = (await deps.states.loadMany(CORPUS_SOURCES)).filter(isUnfinished);
      if (open.length === 0) {
        return false;
      }
      await Promise.all(open.map((state) => deps.states.save({ ...state, ...CLEARED_RUN })));
      await deps.alarms.clear(ALARM_RESUME);
      await publishIdle(deps);
      deps.log.info('Abandoned the unfinished sync runs on cancel.', { count: open.length });
      return true;
    });
    return outcome.acquired && outcome.value;
  } catch {
    deps.log.error('The unfinished sync runs could not be abandoned.');
    return false;
  }
}
