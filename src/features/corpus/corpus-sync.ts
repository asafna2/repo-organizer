// The corpus sync (PRD 3.5): the starred and owned lists through REST Link pagination, one page
// at a time and strictly in sequence. Each page is merged and written together with its
// checkpoint in one Dexie transaction, so a run stopped at any point (the service worker was
// killed, the network dropped, a rate limit) resumes from the saved `nextUrl` with the same run
// id. Removals are marked only when a full run completes; a run that stops marks none. When every
// source completed without skipped items, the saved repositories, which have no GitHub list, are
// refreshed over GraphQL (T3.24, saved-refresh.ts); a failed refresh changes nothing and the next
// full sync tries again. Callers hold the sync lock (sync-lock.ts) for the whole call.
//
// Gate G5 interim default (spike not run yet): REST only, no GraphQL for the corpus.
// Gate G6 interim default (spike not run yet): no conditional requests (no ETag on page 1), and
// the owned list is reconciled in full on every run, without `since`.
import { GitHubValidationError, type GitHubApiError } from '@/features/github-api/errors';
import { runForkRefresh } from '@/features/forks/fork-refresh';
import { refreshSavedRepos } from '@/features/saved/saved-refresh';
import type { SyncState } from '@/shared/db/types';
import { runIncremental } from './corpus-incremental';
import type { CorpusSource } from './merge-repos';
import { purgeGoneRepos, reconcileSource } from './reconcile';
import {
  CLEARED_RUN,
  CORPUS_SOURCES,
  FIRST_PAGE,
  cancelRun,
  failRun,
  fetchPage,
  guarded,
  isAborted,
  isCheckpointFresh,
  isSharedFailure,
  isUnfinished,
  laterOf,
  nowIso,
  summarize,
  toPageWrite,
  toRun,
  writePage,
  type CorpusSyncDeps,
  type CorpusSyncResult,
  type Run,
  type SourceOutcome,
  type UnfinishedRun,
} from './sync-run';
import { EMPTY_TRAIL, nextProblem, walked, type WalkTrail } from './walk-guard';

export {
  CHECKPOINT_MAX_AGE_MS,
  CORPUS_SOURCES,
  CorpusStorageError,
  RETRY_SOON_MS,
  isCheckpointFresh,
  isUnfinished,
  retryAtOf,
} from './sync-run';
export type {
  CorpusSyncDeps,
  CorpusSyncResult,
  PageProgress,
  SourceOutcome,
  SyncFailure,
  UnfinishedRun,
} from './sync-run';

interface Cursor extends WalkTrail {
  readonly url: string | null;
  readonly items: number;
}

type FullStep =
  | { readonly kind: 'next'; readonly state: SyncState; readonly cursor: Cursor }
  | { readonly kind: 'stop'; readonly outcome: SourceOutcome };

function freshFullRun(run: Run, state: SyncState, source: CorpusSource): UnfinishedRun {
  return {
    ...state,
    phase: 'idle',
    mode: 'full',
    runId: run.newRunId(),
    nextUrl: FIRST_PAGE[source],
    checkpointAt: nowIso(run),
    lastError: null,
    skippedItems: 0,
  };
}

function isOffBase(error: GitHubApiError): boolean {
  return error instanceof GitHubValidationError && error.paths.join() === 'url';
}

/** A checkpoint off the API base cannot be resumed: the source starts again from page 1. */
function stopFull(
  run: Run,
  source: CorpusSource,
  start: UnfinishedRun,
  state: SyncState,
  error: GitHubApiError,
): Promise<SourceOutcome> {
  if (isAborted(run, error)) {
    return cancelRun(run, source, 'full');
  }
  if (isOffBase(error) && state.nextUrl === start.nextUrl && start.nextUrl !== FIRST_PAGE[source]) {
    run.log.warn('A sync checkpoint was not on the API base; the run starts again.', { source });
    return walkFull(run, source, freshFullRun(run, state, source));
  }
  return failRun(run, source, 'full', state, error);
}

async function fullStep(
  run: Run,
  source: CorpusSource,
  start: UnfinishedRun,
  state: SyncState,
  cursor: Cursor & { readonly url: string },
): Promise<FullStep> {
  if (isAborted(run)) {
    return { kind: 'stop', outcome: await cancelRun(run, source, 'full') };
  }
  const page = await fetchPage(run, source, cursor.url);
  if (!page.success) {
    return { kind: 'stop', outcome: await stopFull(run, source, start, state, page.error) };
  }
  const trail = walked(cursor, cursor.url, run.client.baseUrl);
  const bad = nextProblem(page.data.nextUrl, trail, run.client.baseUrl, run.maxPages);
  if (bad !== null) {
    return { kind: 'stop', outcome: await failRun(run, source, 'full', state, bad) };
  }
  // A page that came back ends a series of secondary rate limits (review M4).
  const next = {
    ...state,
    nextUrl: page.data.nextUrl,
    checkpointAt: nowIso(run),
    secondaryLimits: 0,
  };
  const written = await writePage(run, source, start.runId, toPageWrite(page.data), next);
  if (!written.success) {
    return { kind: 'stop', outcome: await failRun(run, source, 'full', state, written.error) };
  }
  const moved = { ...trail, url: page.data.nextUrl, items: cursor.items + page.data.items.length };
  await run.onPage({
    source,
    mode: 'full',
    runId: start.runId,
    pages: moved.pages,
    items: moved.items,
  });
  return { kind: 'next', state: written.data ?? next, cursor: moved };
}

async function completeFull(
  run: Run,
  source: CorpusSource,
  start: UnfinishedRun,
  state: SyncState,
  cursor: Cursor,
): Promise<SourceOutcome> {
  // The run saw every page: only now may the repositories it did not see lose the source.
  const clean = state.skippedItems === 0;
  await reconcileSource(run.reconcile, source, start.runId, { clean });
  const newest =
    source === 'starred'
      ? laterOf(state.highWaterMark, await run.repos.newestStarredAt(start.runId))
      : state.highWaterMark;
  const at = nowIso(run);
  await run.states.save({
    ...state,
    ...CLEARED_RUN,
    highWaterMark: newest,
    lastFullAt: at,
    lastSuccessAt: at,
    lastError: null,
  });
  const { pages, items } = cursor;
  return { status: 'completed', source, mode: 'full', pages, items, clean };
}

async function walkFull(
  run: Run,
  source: CorpusSource,
  start: UnfinishedRun,
): Promise<SourceOutcome> {
  // A new start clears the last error: a 401 blocks scheduled syncs only while it is current (M2).
  let state: SyncState = await run.states.save({ ...start, phase: 'running', lastError: null });
  let cursor: Cursor = { ...EMPTY_TRAIL, url: start.nextUrl, items: 0 };
  while (cursor.url !== null) {
    const step = await fullStep(run, source, start, state, { ...cursor, url: cursor.url });
    if (step.kind === 'stop') {
      return step.outcome;
    }
    state = step.state;
    cursor = step.cursor;
  }
  return completeFull(run, source, start, state, cursor);
}

/** Resumes the source's unfinished run when its checkpoint is fresh, or starts a new one. */
async function runFullSource(run: Run, source: CorpusSource): Promise<SourceOutcome> {
  const stored = await run.states.load(source);
  const resumable = isUnfinished(stored) && isCheckpointFresh(stored, run.clock.now());
  return walkFull(run, source, resumable ? stored : freshFullRun(run, stored, source));
}

/**
 * Runs every source that has an unfinished full run, in order. A cancel, or a failure that every
 * source would repeat, stops it; a failure of one source alone does not (review M5).
 */
async function drain(run: Run): Promise<readonly SourceOutcome[]> {
  let outcomes: readonly SourceOutcome[] = [];
  for (const source of CORPUS_SOURCES) {
    if (isUnfinished(await run.states.load(source))) {
      const outcome = await runFullSource(run, source);
      outcomes = [...outcomes, outcome];
      if (
        outcome.status === 'cancelled' ||
        (outcome.status === 'failed' && isSharedFailure(outcome.error))
      ) {
        return outcomes;
      }
    }
  }
  return outcomes;
}

/** Every source of the call completed a full run without skipped items (reconcile's `clean`). */
function isCleanRun(result: CorpusSyncResult): boolean {
  return (
    result.status === 'completed' &&
    result.outcomes.every((outcome) => outcome.status === 'completed' && outcome.clean === true)
  );
}

/**
 * T3.24, D16: the saved repositories with the full reconcile. A failure is logged by the refresh
 * and changes nothing; the sync stays completed, and the next full sync tries again. The run's
 * signal stops the refresh too (review L1).
 */
async function refreshSaved(run: Run): Promise<void> {
  if (run.graphql === null || isAborted(run)) {
    return;
  }
  const signal = run.signal === null ? {} : { signal: run.signal };
  await refreshSavedRepos({
    ...{ db: run.db, client: run.graphql, clock: run.clock, logger: run.log },
    ...signal,
  });
}

/**
 * Round 3, the user's item 17 (T11.06 brought forward): the status of the own forks that are a
 * day old, with the daily full sync. It writes only `forkStatus`, ends quietly at a rate limit or
 * a low budget, and never changes the sync's result. The run's signal stops it too.
 */
async function refreshForks(run: Run): Promise<void> {
  if (isAborted(run)) {
    return;
  }
  const signal = run.signal === null ? {} : { signal: run.signal };
  // Code review L7 (round 3): a run of "Check now" in flight is joined, not doubled.
  await runForkRefresh({
    ...{ db: run.db, client: run.client, clock: run.clock, logger: run.log },
    ...signal,
  });
}

/**
 * Drains the unfinished runs. When every source completed, deletes expired gone repositories
 * and checks the own forks that are due, and when every source was also clean, refreshes the
 * saved repositories.
 */
async function drainAndPurge(run: Run): Promise<CorpusSyncResult> {
  const result = summarize(await drain(run));
  if (result.status === 'completed') {
    await purgeGoneRepos(run.reconcile);
  }
  if (isCleanRun(result)) {
    await refreshSaved(run);
  }
  if (result.status === 'completed') {
    await refreshForks(run);
  }
  return result;
}

async function fullSync(run: Run): Promise<CorpusSyncResult> {
  for (const source of CORPUS_SOURCES) {
    const state = await run.states.load(source);
    if (!isUnfinished(state) || !isCheckpointFresh(state, run.clock.now())) {
      await run.states.save(freshFullRun(run, state, source));
    }
  }
  return drainAndPurge(run);
}

/**
 * A full sync of every source (PRD 3.5 "reconcile"): fresh checkpoints are resumed, the others
 * start from page 1. Each completed source marks its removals.
 */
export function runFullSync(deps: CorpusSyncDeps): Promise<CorpusSyncResult> {
  const run = toRun(deps);
  return guarded(run, () => fullSync(run));
}

/** Continues the unfinished full runs only (the `sync:resume` alarm); `idle` when there are none. */
export function resumeSync(deps: CorpusSyncDeps): Promise<CorpusSyncResult> {
  const run = toRun(deps);
  return guarded(run, () => drainAndPurge(run));
}

/** An incremental sync runs a full one when the last full sync is older than this (review M3). */
export const FULL_SYNC_MAX_AGE_MS = 24 * 60 * 60_000;

function isFullDue(run: Run, lastFullAt: string | null | undefined): boolean {
  return (
    lastFullAt === null ||
    lastFullAt === undefined ||
    run.clock.now() - Date.parse(lastFullAt) > FULL_SYNC_MAX_AGE_MS
  );
}

/**
 * New stars only (PRD 3.5). The first sync, a sync while a full run is unfinished, and a sync more
 * than a day after the last full one run the full sync instead: a scheduled full sync that found
 * the lock taken is not lost (review M3).
 */
export function runIncrementalSync(deps: CorpusSyncDeps): Promise<CorpusSyncResult> {
  const run = toRun(deps);
  return guarded(run, async () => {
    const states = await run.states.loadMany(CORPUS_SOURCES);
    if (states.some(isUnfinished)) {
      return drainAndPurge(run);
    }
    if (isFullDue(run, states[0]?.lastFullAt)) {
      return fullSync(run);
    }
    return summarize([await runIncremental(run)]);
  });
}
