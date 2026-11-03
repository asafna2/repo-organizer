// The corpus sync (PRD 3.5): the starred and owned lists through REST Link pagination, one page
// at a time and strictly in sequence. Each page is merged and written together with its
// checkpoint in one Dexie transaction, so a run stopped at any point (the service worker was
// killed, the network dropped, a rate limit) resumes from the saved `nextUrl` with the same run
// id. Removals are marked only when a full run completes; a run that stops marks none. Callers
// hold the sync lock (sync-lock.ts) for the whole call.
//
// Gate G5 interim default (spike not run yet): REST only, no GraphQL for the corpus.
// Gate G6 interim default (spike not run yet): no conditional requests (no ETag on page 1), and
// the owned list is reconciled in full on every run, without `since`.
import { GitHubValidationError, type GitHubApiError } from '@/features/github-api/errors';
import { STARRED_FIRST_PAGE } from '@/features/github-api/starred-api';
import type { IsoDateTime, SyncState } from '@/shared/db/types';
import { ok } from '@/shared/result';
import type { CorpusSource, IncomingRepo } from './merge-repos';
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

interface Cursor {
  readonly url: string | null;
  readonly pages: number;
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
  const moved = {
    url: page.data.nextUrl,
    pages: cursor.pages + 1,
    items: cursor.items + page.data.items.length,
  };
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
  await reconcileSource(run.reconcile, source, start.runId, { clean: state.skippedItems === 0 });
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
  return { status: 'completed', source, mode: 'full', pages: cursor.pages, items: cursor.items };
}

async function walkFull(
  run: Run,
  source: CorpusSource,
  start: UnfinishedRun,
): Promise<SourceOutcome> {
  // A new start clears the last error: a 401 blocks scheduled syncs only while it is current (M2).
  let state: SyncState = await run.states.save({ ...start, phase: 'running', lastError: null });
  let cursor: Cursor = { url: start.nextUrl, pages: 0, items: 0 };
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

/** Drains the unfinished runs; when every source completed, deletes expired gone repositories. */
async function drainAndPurge(run: Run): Promise<CorpusSyncResult> {
  const result = summarize(await drain(run));
  if (result.status === 'completed') {
    await purgeGoneRepos(run.reconcile);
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

interface IncrementalCursor extends Cursor {
  readonly newest: IsoDateTime | null;
}

type IncrementalStep =
  | { readonly kind: 'next'; readonly cursor: IncrementalCursor }
  | { readonly kind: 'stop'; readonly outcome: SourceOutcome };

function newerThan(since: number | null): (item: IncomingRepo) => boolean {
  return (item) =>
    since === null || (item.starredAt !== null && Date.parse(item.starredAt) > since);
}

async function incrementalStep(
  run: Run,
  state: SyncState & { readonly runId: string },
  since: number | null,
  cursor: IncrementalCursor & { readonly url: string },
): Promise<IncrementalStep> {
  if (isAborted(run)) {
    return { kind: 'stop', outcome: await cancelRun(run, 'starred', 'incremental') };
  }
  const page = await fetchPage(run, 'starred', cursor.url);
  if (!page.success) {
    const outcome = isAborted(run, page.error)
      ? await cancelRun(run, 'starred', 'incremental')
      : await failRun(run, 'starred', 'incremental', state, page.error);
    return { kind: 'stop', outcome };
  }
  const fresh = page.data.items.filter(newerThan(since));
  const write = { items: fresh, seenIds: [], unidentified: 0 };
  const written =
    fresh.length === 0 ? ok(null) : await writePage(run, 'starred', state.runId, write, null);
  if (!written.success) {
    const outcome = await failRun(run, 'starred', 'incremental', state, written.error);
    return { kind: 'stop', outcome };
  }
  const moved = {
    url: fresh.length < page.data.items.length ? null : page.data.nextUrl,
    pages: cursor.pages + 1,
    items: cursor.items + fresh.length,
    newest: fresh.reduce((newest, item) => laterOf(newest, item.starredAt), cursor.newest),
  };
  const progress = { pages: moved.pages, items: moved.items };
  await run.onPage({ source: 'starred', mode: 'incremental', runId: state.runId, ...progress });
  return { kind: 'next', cursor: moved };
}

/** New stars only: page 1 onwards until a star at or before the mark; the mark moves at the end. */
async function runIncremental(run: Run): Promise<SourceOutcome> {
  const stored = await run.states.load('starred');
  const runId = run.newRunId();
  const state = { ...stored, phase: 'running', mode: 'incremental', runId, nextUrl: null } as const;
  await run.states.save({ ...state, checkpointAt: null, lastError: null });
  const since = state.highWaterMark === null ? null : Date.parse(state.highWaterMark);
  let cursor: IncrementalCursor = {
    url: STARRED_FIRST_PAGE,
    pages: 0,
    items: 0,
    newest: state.highWaterMark,
  };
  while (cursor.url !== null) {
    const step = await incrementalStep(run, state, since, { ...cursor, url: cursor.url });
    if (step.kind === 'stop') {
      return step.outcome;
    }
    cursor = step.cursor;
  }
  const highWaterMark = cursor.newest;
  await run.states.save({
    ...state,
    ...CLEARED_RUN,
    highWaterMark,
    lastSuccessAt: nowIso(run),
    lastError: null,
    secondaryLimits: 0,
  });
  return {
    status: 'completed',
    source: 'starred',
    mode: 'incremental',
    pages: cursor.pages,
    items: cursor.items,
  };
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

/**
 * New stars only (PRD 3.5). The first sync, and a sync while a full run is unfinished, run the
 * full sync instead.
 */
export function runIncrementalSync(deps: CorpusSyncDeps): Promise<CorpusSyncResult> {
  const run = toRun(deps);
  return guarded(run, async () => {
    const states = await run.states.loadMany(CORPUS_SOURCES);
    if (states.some(isUnfinished)) {
      return drainAndPurge(run);
    }
    if (states[0]?.lastFullAt === null) {
      return fullSync(run);
    }
    return summarize([await runIncremental(run)]);
  });
}
