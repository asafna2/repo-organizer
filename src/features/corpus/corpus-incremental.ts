// The incremental corpus sync (PRD 3.5): new stars only. It reads the starred list from page 1
// until it reaches a star at or before the high-water mark, writes the newer ones, and moves the
// mark at the end of a complete walk. It keeps no checkpoint: after an interruption it starts
// again from page 1. Callers hold the sync lock (sync-lock.ts) for the whole call.
import { STARRED_FIRST_PAGE } from '@/features/github-api/starred-api';
import type { IsoDateTime, SyncState } from '@/shared/db/types';
import { ok } from '@/shared/result';
import type { IncomingRepo } from './merge-repos';
import {
  CLEARED_RUN,
  cancelRun,
  failRun,
  fetchPage,
  isAborted,
  laterOf,
  nowIso,
  writePage,
  type Run,
  type SourceOutcome,
} from './sync-run';
import { EMPTY_TRAIL, nextProblem, walked, type WalkTrail } from './walk-guard';

interface IncrementalCursor extends WalkTrail {
  readonly url: string | null;
  readonly items: number;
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
  const next = fresh.length < page.data.items.length ? null : page.data.nextUrl;
  const trail = walked(cursor, cursor.url, run.client.baseUrl);
  const bad = nextProblem(next, trail, run.client.baseUrl, run.maxPages);
  if (bad !== null) {
    return { kind: 'stop', outcome: await failRun(run, 'starred', 'incremental', state, bad) };
  }
  const write = { items: fresh, seenIds: [], unidentified: 0 };
  const written =
    fresh.length === 0 ? ok(null) : await writePage(run, 'starred', state.runId, write, null);
  if (!written.success) {
    const outcome = await failRun(run, 'starred', 'incremental', state, written.error);
    return { kind: 'stop', outcome };
  }
  const moved = {
    ...trail,
    url: next,
    items: cursor.items + fresh.length,
    newest: fresh.reduce((newest, item) => laterOf(newest, item.starredAt), cursor.newest),
  };
  const progress = { pages: moved.pages, items: moved.items };
  await run.onPage({ source: 'starred', mode: 'incremental', runId: state.runId, ...progress });
  return { kind: 'next', cursor: moved };
}

/** New stars only: page 1 onwards until a star at or before the mark; the mark moves at the end. */
export async function runIncremental(run: Run): Promise<SourceOutcome> {
  const stored = await run.states.load('starred');
  const runId = run.newRunId();
  const state = { ...stored, phase: 'running', mode: 'incremental', runId, nextUrl: null } as const;
  await run.states.save({ ...state, checkpointAt: null, lastError: null });
  const since = state.highWaterMark === null ? null : Date.parse(state.highWaterMark);
  let cursor: IncrementalCursor = {
    ...EMPTY_TRAIL,
    url: STARRED_FIRST_PAGE,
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
