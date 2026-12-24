// T8.06 (PRD 3.7, R7, R12; Gate G7 conservative branch, decision of 2026-11-19; fix round): the
// Gist sync. A run of an enabled device makes attempts (gist-run.ts: pull, merge, write here, push
// and read back) until one is not raced, at most MAX_ATTEMPTS times, with at most one rolling
// backup a run. The outcome is recorded in the state row: a success clears the error, notes the
// stamp mark the merge read (local edits after it make the debounce run, code review M3), the
// size guard, the far-future stamps it clamped and the folders repaired for a one-time notice. A
// mass deletion stops before any write and waits for the user's confirmation, which one run uses
// up (fix round decision 4). A failure is kept with its i18n key; one that means the token lacks
// the Gists permission or the gist is gone or public turns the sync off (gist-errors.ts). Anything
// unexpected ends the run the same way, never leaving it "running" (code review M5). Local data is
// never harmed: a failure before the write changes nothing, and the write is one transaction.
// Enabling (the live check of the user's button) lives in gist-enable.ts.
import type { RepoOrganizerDb } from '@/shared/db/db';
import type { GistState, GistSyncError } from '@/shared/db/gist-types';
import { logger as sharedLogger } from '@/shared/logger';
import { err, ok, type Result } from '@/shared/result';
import {
  MASS_DELETE_FAILURE,
  RACE_FAILURE,
  TOKEN_FAILURE,
  UNEXPECTED_FAILURE,
  type SyncFailure,
} from './gist-errors';
import { attemptSync, nowIso, type AttemptSummary, type GistSyncDeps } from './gist-run';
import {
  INITIAL_GIST_STATE,
  MAX_WAITING_KEPT,
  loadGistState,
  updateGistState,
} from './gist-state-store';
import type { MassDeletion } from './mass-delete';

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

type LoopResult = Result<RunSummary | MassDeletion, SyncFailure>;

async function syncLoop(deps: GistSyncDeps, state: GistState): Promise<LoopResult> {
  const { deviceId } = await deps.meta.forWrite();
  let backedUp = false;
  for (let attempts = 1; attempts <= MAX_ATTEMPTS; attempts += 1) {
    const plan = {
      last: attempts === MAX_ATTEMPTS,
      backedUp,
      allowToken: state.allowMassDeleteToken,
    };
    const result = await attemptSync(deps, state.gistId ?? '', { deviceId, plan });
    if (!result.success) {
      return result;
    }
    if (result.data.kind === 'done') {
      return ok({ ...result.data.summary, attempts });
    }
    if (result.data.kind === 'mass-delete') {
      return ok(result.data.found);
    }
    backedUp = result.data.backedUp;
  }
  return err(RACE_FAILURE);
}

/** When a failure happened: a refusal of the token, when the run loaded it (review round 2 L4). */
function failedAt(deps: GistSyncDeps, failure: SyncFailure): string {
  const { tokenLoadedAt } = deps;
  return failure.code === TOKEN_FAILURE.code && tokenLoadedAt !== undefined
    ? new Date(tokenLoadedAt).toISOString()
    : nowIso(deps.clock);
}

/** Keeps the failure in the state row; a failure that disables turns the sync off. */
export async function recordFailure(
  deps: GistSyncDeps,
  failure: SyncFailure,
): Promise<GistSyncOutcome> {
  const error = {
    code: failure.code,
    messageKey: failure.messageKey,
    at: failedAt(deps, failure),
  };
  await updateGistState(deps.db, (state) =>
    failure.disable
      ? { ...state, enabled: false, phase: 'off', gistId: null, htmlUrl: null, lastError: error }
      : { ...state, phase: state.enabled ? 'error' : 'off', lastError: error },
  );
  (deps.logger ?? sharedLogger).warn('A Gist sync failed.', { code: failure.code });
  return { status: 'failed', error, disabled: failure.disable };
}

async function recordMassDeletion(
  deps: GistSyncDeps,
  found: MassDeletion,
  /** A confirmation was given, for another plan: say the numbers changed. */
  confirmed: boolean,
): Promise<GistSyncOutcome> {
  const at = nowIso(deps.clock);
  await updateGistState(deps.db, (state) => ({
    ...state,
    massDelete: { counts: found.counts, token: found.token, at },
  }));
  const failure = confirmed
    ? { ...MASS_DELETE_FAILURE, messageKey: 'errors.gist.confirmChanged' as const }
    : MASS_DELETE_FAILURE;
  return recordFailure(deps, failure);
}

/** Keeps the success in the state row, with the notices and the size guard. */
export async function recordSuccess(
  deps: GistSyncDeps,
  summary: RunSummary,
): Promise<GistSyncOutcome> {
  const at = nowIso(deps.clock);
  const { repairs, skipped, clamped } = summary;
  await updateGistState(deps.db, (state): GistState => ({
    ...state,
    // A run the user turned off meanwhile stays off.
    phase: state.enabled ? 'idle' : 'off',
    lastSyncedAt: at,
    lastError: null,
    syncedStamp: summary.syncedStamp,
    nearLimit: summary.nearLimit,
    skippedRecords: skipped,
    clampedRecords: clamped,
    // L3-1: the first ones and the count; more never makes the save throw.
    waitingNotes: summary.waitingNotes.slice(0, MAX_WAITING_KEPT),
    waitingNoteCount: summary.waitingNotes.length,
    unwritableNotes: summary.unwritableNotes.slice(0, MAX_WAITING_KEPT),
    massDelete: null,
    repairNotice:
      repairs === 0
        ? state.repairNotice
        : { count: (state.repairNotice?.count ?? 0) + repairs, at },
  }));
  const log = deps.logger ?? sharedLogger;
  if (repairs > 0) {
    log.info('Gist sync repaired the folder tree.', { repairs });
  }
  if (skipped + clamped > 0) {
    log.warn('Gist sync kept aside or clamped records of the gist.', { skipped, clamped });
  }
  const { pushed, written, conflicts, attempts } = summary;
  return { status: 'synced', pushed, written, conflicts, repairs, attempts };
}

/** The loop, with anything unexpected turned into a failure (code review M5). */
export async function guardedLoop(deps: GistSyncDeps, state: GistState): Promise<LoopResult> {
  try {
    return await syncLoop(deps, state);
  } catch {
    return err(UNEXPECTED_FAILURE);
  }
}

/** One sync of an enabled device; `off` when the user has not turned it on. */
export async function runGistSync(deps: GistSyncDeps): Promise<GistSyncOutcome> {
  const state = await loadGistState(deps.db);
  if (!state.enabled || state.gistId === null) {
    return { status: 'off' };
  }
  const attemptAt = nowIso(deps.clock);
  // One run uses up the user's confirmation of a mass deletion, whatever its outcome.
  await updateGistState(deps.db, (current) => ({
    ...current,
    phase: 'running',
    lastAttemptAt: attemptAt,
    allowMassDeleteToken: null,
  }));
  const result = await guardedLoop(deps, state);
  if (!result.success) {
    return recordFailure(deps, result.error);
  }
  return 'token' in result.data
    ? recordMassDeletion(deps, result.data, state.allowMassDeleteToken !== null)
    : recordSuccess(deps, result.data);
}

/**
 * Lets the next run end exactly what the guard stopped, named by its token (re-review N3); false
 * when nothing waits or the token is not the one stopped.
 */
export async function allowMassDeletion(db: RepoOrganizerDb, token: string): Promise<boolean> {
  const state = await updateGistState(db, (current) =>
    current.massDelete?.token === token ? { ...current, allowMassDeleteToken: token } : current,
  );
  return state.allowMassDeleteToken === token;
}

/** Turns the sync off; the gist stays on GitHub, and turning on again finds it. */
export async function disableGistSync(db: RepoOrganizerDb): Promise<void> {
  await updateGistState(db, (state) => ({
    ...INITIAL_GIST_STATE,
    lastSyncedAt: state.lastSyncedAt,
    // R3-6: the note vectors stay with their gist, for turning the sync on again.
    vectorGistId: state.vectorGistId,
  }));
}
