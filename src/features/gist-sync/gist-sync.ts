// T8.06 (PRD 3.7, R7, R12; Gate G7 conservative branch, decision of 2026-11-19): the Gist sync.
// A run of an enabled device makes attempts (gist-run.ts: pull, merge, write here with a backup,
// push and read back) until one is not raced, at most MAX_ATTEMPTS times. The outcome is recorded
// in the state row: a success clears the error, notes the stamp high-water mark (local edits after
// it make the debounce run), the size guard and the folders repaired for a one-time notice; a
// failure is kept with its i18n key, and one that means the token lacks the Gists permission or
// the gist is gone or public turns the sync off (gist-errors.ts). Local data is never harmed: a
// failure before the write changes nothing, and the write is one transaction. Enabling (the live
// check of the user's button) lives in gist-enable.ts.
import type { RepoOrganizerDb } from '@/shared/db/db';
import type { GistState, GistSyncError } from '@/shared/db/gist-types';
import { metaEntrySchema } from '@/shared/db/schema';
import { logger as sharedLogger } from '@/shared/logger';
import { err, ok, type Result } from '@/shared/result';
import { RACE_FAILURE, type SyncFailure } from './gist-errors';
import { attemptSync, nowIso, type AttemptSummary, type GistSyncDeps } from './gist-run';
import { INITIAL_GIST_STATE, loadGistState, updateGistState } from './gist-state-store';

export type { GistSyncDeps } from './gist-run';

export const MAX_ATTEMPTS = 3;

export interface SyncedOutcome {
  readonly status: 'synced';
  /** Whether this run wrote the gist. */
  readonly pushed: boolean;
  /** Records written or deleted on this device. */
  readonly written: number;
  readonly conflicts: number;
  readonly repairs: number;
  readonly attempts: number;
}

export type GistSyncOutcome =
  | SyncedOutcome
  | { readonly status: 'off' }
  | { readonly status: 'failed'; readonly error: GistSyncError; readonly disabled: boolean };

export interface RunSummary extends AttemptSummary {
  readonly attempts: number;
}

async function lastStamp(db: RepoOrganizerDb): Promise<string | null> {
  const entry = metaEntrySchema.safeParse(await db.meta.get('lastStamp'));
  return entry.success && entry.data.key === 'lastStamp' ? entry.data.value : null;
}

async function syncLoop(
  deps: GistSyncDeps,
  gistId: string,
): Promise<Result<RunSummary, SyncFailure>> {
  const { deviceId } = await deps.meta.forWrite();
  for (let attempts = 1; attempts <= MAX_ATTEMPTS; attempts += 1) {
    const result = await attemptSync(deps, gistId, deviceId);
    if (!result.success) {
      return result;
    }
    if (result.data !== 'raced') {
      return ok({ ...result.data, attempts });
    }
  }
  return err(RACE_FAILURE);
}

/** Keeps the failure in the state row; a failure that disables turns the sync off. */
export async function recordFailure(
  deps: GistSyncDeps,
  failure: SyncFailure,
): Promise<GistSyncOutcome> {
  const error = { code: failure.code, messageKey: failure.messageKey, at: nowIso(deps.clock) };
  await updateGistState(deps.db, (state) =>
    failure.disable
      ? { ...state, enabled: false, phase: 'off', gistId: null, htmlUrl: null, lastError: error }
      : { ...state, phase: state.enabled ? 'error' : 'off', lastError: error },
  );
  (deps.logger ?? sharedLogger).warn('A Gist sync failed.', { code: failure.code });
  return { status: 'failed', error, disabled: failure.disable };
}

/** Keeps the success in the state row, with the repair notice and the size guard. */
export async function recordSuccess(
  deps: GistSyncDeps,
  summary: RunSummary,
): Promise<GistSyncOutcome> {
  const at = nowIso(deps.clock);
  const syncedStamp = await lastStamp(deps.db);
  const { repairs, skipped } = summary;
  await updateGistState(deps.db, (state): GistState => ({
    ...state,
    // A run the user turned off meanwhile stays off.
    phase: state.enabled ? 'idle' : 'off',
    lastSyncedAt: at,
    lastError: null,
    syncedStamp,
    nearLimit: summary.nearLimit,
    skippedRecords: skipped,
    repairNotice:
      repairs === 0
        ? state.repairNotice
        : { count: (state.repairNotice?.count ?? 0) + repairs, at },
  }));
  const log = deps.logger ?? sharedLogger;
  if (repairs > 0) {
    log.info('Gist sync repaired the folder tree.', { repairs });
  }
  if (skipped > 0) {
    log.warn('Gist sync skipped records that failed their schema.', { skipped });
  }
  const { pushed, written, conflicts, attempts } = summary;
  return { status: 'synced', pushed, written, conflicts, repairs, attempts };
}

/** One sync of an enabled device; `off` when the user has not turned it on. */
export async function runGistSync(deps: GistSyncDeps): Promise<GistSyncOutcome> {
  const state = await loadGistState(deps.db);
  if (!state.enabled || state.gistId === null) {
    return { status: 'off' };
  }
  const { gistId } = state;
  const attemptAt = nowIso(deps.clock);
  await updateGistState(deps.db, (current) => ({
    ...current,
    phase: 'running',
    lastAttemptAt: attemptAt,
  }));
  const result = await syncLoop(deps, gistId);
  return result.success ? recordSuccess(deps, result.data) : recordFailure(deps, result.error);
}

/** Turns the sync off; the gist stays on GitHub, and turning on again finds it. */
export async function disableGistSync(db: RepoOrganizerDb): Promise<void> {
  await updateGistState(db, (state) => ({
    ...INITIAL_GIST_STATE,
    lastSyncedAt: state.lastSyncedAt,
  }));
}
