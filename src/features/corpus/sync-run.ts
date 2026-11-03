// The parts of a corpus sync run that the full and the incremental walks share (PRD 3.5): the
// dependencies, the outcomes, fetching one page, and writing it with its checkpoint in one Dexie
// transaction. Logs carry codes and counts only, never names, URLs or tokens.
import type { Table } from 'dexie';
import {
  GitHubHttpError,
  GitHubNetworkError,
  GitHubRateLimitError,
  GitHubSecondaryRateLimitError,
  type GitHubApiError,
} from '@/features/github-api/errors';
import type { GraphQLClient } from '@/features/github-api/graphql-client';
import type { GitHubClient } from '@/features/github-api/http-client';
import { SECONDARY_BACKOFF_MS } from '@/features/github-api/rate-limit';
import type { PageRequestOptions, RepoPage } from '@/features/github-api/repo-page';
import { STARRED_FIRST_PAGE, fetchStarredPage } from '@/features/github-api/starred-api';
import { USER_REPOS_FIRST_PAGE, fetchUserReposPage } from '@/features/github-api/user-repos-api';
import type { RepoOrganizerDb } from '@/shared/db/db';
import type { IsoDateTime, SyncMode, SyncState } from '@/shared/db/types';
import type { MessageKey } from '@/shared/i18n/en';
import { logger as sharedLogger, type Logger } from '@/shared/logger';
import { map, tryCatchAsync, type Result } from '@/shared/result';
import { systemClock, type Clock } from '@/shared/time/clock';
import {
  fromOwned,
  fromStarred,
  markSeen,
  mergeRepos,
  type CorpusSource,
  type IncomingRepo,
} from './merge-repos';
import type { ReconcileDeps, UserDataProbe } from './reconcile';
import { createRepoStore, laterOf, type RepoStore } from './repo-store';
import { createSyncStateStore, type SyncStateStore } from './sync-state-store';
import { MAX_PAGES_PER_CALL } from './walk-guard';

/** PRD 3.5: a checkpoint that has not moved for this long is abandoned and a new run starts. */
export const CHECKPOINT_MAX_AGE_MS = 60 * 60_000;
/** A network error or a 5xx page is retried by the next `sync:resume` alarm, a minute later. */
export const RETRY_SOON_MS = 60_000;
/** Full runs walk the sources in this order. */
export const CORPUS_SOURCES: readonly CorpusSource[] = ['starred', 'owned'];

export const FIRST_PAGE: Readonly<Record<CorpusSource, string>> = {
  starred: STARRED_FIRST_PAGE,
  owned: USER_REPOS_FIRST_PAGE,
};

export interface PageProgress {
  readonly source: CorpusSource;
  readonly mode: SyncMode;
  readonly runId: string;
  /** Pages written by this call so far. */
  readonly pages: number;
  /** Repositories written by this call so far. */
  readonly items: number;
}

export interface CorpusSyncDeps {
  readonly db: RepoOrganizerDb;
  readonly client: GitHubClient;
  readonly clock?: Clock;
  readonly newRunId?: () => string;
  readonly logger?: Logger;
  /** Cancels the run before its next page; the run is abandoned without marking removals. */
  readonly signal?: AbortSignal;
  /** Called after each written page: progress for the dashboard, and the lock lease renewal. */
  readonly onPage?: (progress: PageProgress) => Promise<void>;
  /** Reconcile: the star checks per run (20 by default). */
  readonly verifyLimit?: number;
  /** Reconcile: which gone repositories have user data and must be kept (read from the db). */
  readonly hasUserData?: UserDataProbe;
  /** Reconcile: which repositories are saved in the extension (read from the db by default). */
  readonly isSaved?: UserDataProbe;
  /** Reconcile: the tables the probes read, held in its transactions (the P3 user tables). */
  readonly userTables?: readonly Table[];
  /** The most pages one call walks per source (MAX_PAGES_PER_CALL by default, review L4). */
  readonly maxPages?: number;
  /** The saved repository refresh after a complete clean full sync (T3.24); none: skipped. */
  readonly graphql?: GraphQLClient;
}

/** Why a run stopped: an i18n key for the dashboard and a stable code for diagnostics. */
export interface SyncFailure {
  readonly code: string;
  readonly messageKey: MessageKey;
}

/** The local database refused a write (quota, a closed database). The page is fetched again. */
export class CorpusStorageError extends Error {
  override readonly name = 'CorpusStorageError';
  readonly code = 'storage';
  readonly messageKey = 'errors.sync.storage';

  constructor() {
    super('The local database could not be updated.');
  }
}

export type SourceOutcome =
  | {
      readonly status: 'completed';
      readonly source: CorpusSource;
      readonly mode: SyncMode;
      readonly pages: number;
      readonly items: number;
      /** A full run: whether it skipped no item it could not identify (reconcile's `clean`). */
      readonly clean?: boolean;
    }
  | { readonly status: 'cancelled'; readonly source: CorpusSource; readonly mode: SyncMode }
  | {
      readonly status: 'failed';
      readonly source: CorpusSource;
      readonly mode: SyncMode;
      readonly error: SyncFailure;
      /** When to resume (epoch ms): rate limit reset, retry-after, or a minute; null: never. */
      readonly retryAt: number | null;
    };

export interface CorpusSyncResult {
  /** `idle`: there was nothing to do (a resume without an unfinished run). */
  readonly status: 'completed' | 'failed' | 'cancelled' | 'idle';
  readonly outcomes: readonly SourceOutcome[];
  readonly retryAt: number | null;
  readonly error: SyncFailure | null;
}

/**
 * A full run that has not completed: it has a run id, and the URL of its next page, or no next
 * page when every page is written and only the reconcile is left (a worker stopped then, L1).
 */
export type UnfinishedRun = SyncState & {
  readonly mode: 'full';
  readonly runId: string;
};

export function isUnfinished(state: SyncState): state is UnfinishedRun {
  return state.mode === 'full' && state.runId !== null;
}

export function isCheckpointFresh(state: SyncState, now: number): boolean {
  return (
    state.checkpointAt !== null && now - Date.parse(state.checkpointAt) <= CHECKPOINT_MAX_AGE_MS
  );
}

/**
 * When a failed run should be tried again, or null when only the user or a schedule can.
 * `secondaryLimits` counts the secondary limits in a row, this one included (PRD 3.5, review M4):
 * the wait is retry-after, but at least 1, 2 and then 4 minutes.
 */
export function retryAtOf(error: SyncFailure, now: number, secondaryLimits = 1): number | null {
  if (error instanceof GitHubRateLimitError) {
    return Math.max(error.resetAt, now);
  }
  if (error instanceof GitHubSecondaryRateLimitError) {
    const step = Math.min(Math.max(secondaryLimits, 1), SECONDARY_BACKOFF_MS.length) - 1;
    return now + Math.max(error.retryAfterMs, SECONDARY_BACKOFF_MS[step] ?? 0);
  }
  const transient =
    error instanceof GitHubNetworkError ||
    (error instanceof GitHubHttpError && error.status >= 500);
  return transient ? now + RETRY_SOON_MS : null;
}

/** Failures every source would repeat; a drain stops at them (review M5). */
const SHARED_FAILURES: ReadonlySet<string> = new Set([
  'auth',
  'rate-limit',
  'secondary-rate-limit',
  'network',
  'storage',
  'internal',
]);

/** Whether the failure is not specific to one source, so the other sources should not run. */
export function isSharedFailure(error: SyncFailure): boolean {
  return SHARED_FAILURES.has(error.code);
}

/** After 1, 2 and 4 minutes of backoff, the run waits for the next scheduled sync (review M4). */
const SLOW_DOWN: SyncFailure = { code: 'secondary-rate-limit', messageKey: 'errors.sync.slowDown' };

export interface Run {
  readonly db: RepoOrganizerDb;
  readonly client: GitHubClient;
  readonly clock: Clock;
  readonly newRunId: () => string;
  readonly log: Logger;
  readonly signal: AbortSignal | null;
  readonly onPage: (progress: PageProgress) => Promise<void>;
  readonly maxPages: number;
  readonly states: SyncStateStore;
  readonly repos: RepoStore;
  readonly reconcile: ReconcileDeps;
  /** The client of the saved repository refresh; null skips it. */
  readonly graphql: GraphQLClient | null;
}

export function toRun(deps: CorpusSyncDeps): Run {
  const log = deps.logger ?? sharedLogger;
  const clock = deps.clock ?? systemClock;
  return {
    db: deps.db,
    client: deps.client,
    graphql: deps.graphql ?? null,
    clock,
    newRunId: deps.newRunId ?? (() => crypto.randomUUID()),
    log,
    signal: deps.signal ?? null,
    onPage: deps.onPage ?? (() => Promise.resolve()),
    maxPages: deps.maxPages ?? MAX_PAGES_PER_CALL,
    states: createSyncStateStore(deps.db, log),
    repos: createRepoStore(deps.db, log),
    reconcile: {
      db: deps.db,
      client: deps.client,
      clock,
      logger: log,
      ...(deps.verifyLimit === undefined ? {} : { verifyLimit: deps.verifyLimit }),
      ...(deps.hasUserData === undefined ? {} : { hasUserData: deps.hasUserData }),
      ...(deps.isSaved === undefined ? {} : { isSaved: deps.isSaved }),
      ...(deps.userTables === undefined ? {} : { userTables: deps.userTables }),
    },
  };
}

export function nowIso(run: Run): IsoDateTime {
  return new Date(run.clock.now()).toISOString();
}

export { laterOf };

/** The fields of a state that belong to one run; cleared when the run ends. */
export const CLEARED_RUN = {
  phase: 'idle',
  mode: null,
  runId: null,
  nextUrl: null,
  checkpointAt: null,
  skippedItems: 0,
} as const;

export type PageResult = Result<RepoPage<IncomingRepo>, GitHubApiError>;

/** What a page writes: its valid items, and the stored repositories it listed but not validly. */
export interface PageWrite {
  readonly items: readonly IncomingRepo[];
  /** Invalid items with a readable id: only `seen` changes on their stored records (H1). */
  readonly seenIds: readonly number[];
  /** Invalid items without a readable id: the run cannot tell which repositories they were. */
  readonly unidentified: number;
}

export function toPageWrite(page: RepoPage<IncomingRepo>): PageWrite {
  return {
    items: page.items,
    seenIds: page.invalidIds,
    unidentified: page.invalid.length - page.invalidIds.length,
  };
}

export async function fetchPage(run: Run, source: CorpusSource, url: string): Promise<PageResult> {
  const options: PageRequestOptions = {
    logger: run.log,
    ...(run.signal === null ? {} : { signal: run.signal }),
  };
  if (source === 'starred') {
    const page = await fetchStarredPage(run.client, url, options);
    return map(page, (data) => ({ ...data, items: fromStarred(data.items) }));
  }
  const page = await fetchUserReposPage(run.client, url, options);
  return map(page, (data) => ({ ...data, items: fromOwned(data.items) }));
}

/**
 * Merges and writes a page and, for a full run, its checkpoint, in one transaction: either both
 * land or neither does. Only Dexie calls run inside it (a fetch would end the transaction). A
 * stored repository the page listed but could not write keeps its fields and is stamped as seen;
 * the items the run cannot account for add up in the checkpoint's `skippedItems` (review H1).
 * Answers the saved checkpoint, or null without one.
 */
export function writePage(
  run: Run,
  source: CorpusSource,
  runId: string,
  page: PageWrite,
  checkpoint: SyncState | null,
): Promise<Result<SyncState | null, CorpusStorageError>> {
  const context = { source, runId };
  const validIds = new Set(page.items.map((item) => item.fields.id));
  const seenIds = page.seenIds.filter((id) => !validIds.has(id));
  return tryCatchAsync(
    () =>
      run.db.transaction('rw', run.db.repos, run.db.syncState, async () => {
        const stored = await run.repos.findByIds([...validIds, ...seenIds]);
        const merged = await run.repos.putMany(mergeRepos(stored, page.items, context));
        const unwritten = [...seenIds, ...merged.skippedIds].flatMap((id) => {
          const repo = stored.get(id);
          return repo === undefined ? [] : [markSeen(repo, context)];
        });
        const stamped = await run.repos.putMany(unwritten);
        if (checkpoint === null) {
          return null;
        }
        const skipped = page.unidentified + stamped.skipped;
        return run.states.save({ ...checkpoint, skippedItems: checkpoint.skippedItems + skipped });
      }),
    () => new CorpusStorageError(),
  );
}

export function isAborted(run: Run, error?: GitHubApiError): boolean {
  return run.signal?.aborted === true || (error instanceof GitHubNetworkError && error.aborted);
}

/**
 * Records the failure on the source. A full run keeps its checkpoint for a retry, unless the
 * failure is the source's own and will not pass by itself (a 403 for one list, data of the wrong
 * shape): then the run is abandoned, so it no longer holds up later syncs (review M5).
 */
export async function failRun(
  run: Run,
  source: CorpusSource,
  mode: SyncMode,
  state: SyncState,
  error: SyncFailure,
): Promise<SourceOutcome> {
  const limited = error instanceof GitHubSecondaryRateLimitError;
  const secondaryLimits = limited ? state.secondaryLimits + 1 : state.secondaryLimits;
  const givesUp = limited && secondaryLimits > SECONDARY_BACKOFF_MS.length;
  const failure = givesUp ? SLOW_DOWN : error;
  const retryAt = givesUp ? null : retryAtOf(error, run.clock.now(), secondaryLimits);
  run.log.warn('A corpus sync stopped.', { source, mode, code: failure.code, secondaryLimits });
  const lastError = { code: failure.code, message: failure.messageKey, at: nowIso(run) };
  const abandon = mode === 'full' && retryAt === null && !isSharedFailure(failure);
  const kept = abandon ? { ...state, ...CLEARED_RUN } : state;
  await run.states.save({ ...kept, phase: 'error', lastError, secondaryLimits });
  return { status: 'failed', source, mode, error: failure, retryAt };
}

/** Cancel abandons every unfinished run, so `sync:resume` does not pick one up again. */
export async function cancelRun(
  run: Run,
  source: CorpusSource,
  mode: SyncMode,
): Promise<SourceOutcome> {
  const states = await run.states.loadMany(CORPUS_SOURCES);
  await Promise.all(states.map((state) => run.states.save({ ...state, ...CLEARED_RUN })));
  run.log.info('A corpus sync was cancelled.', { source, mode });
  return { status: 'cancelled', source, mode };
}

/**
 * The result of a call: idle without outcomes, cancelled when a source was, failed when any source
 * failed (the first failure, and the earliest retry), else completed.
 */
export function summarize(outcomes: readonly SourceOutcome[]): CorpusSyncResult {
  if (outcomes.length === 0) {
    return { status: 'idle', outcomes, retryAt: null, error: null };
  }
  if (outcomes.some((outcome) => outcome.status === 'cancelled')) {
    return { status: 'cancelled', outcomes, retryAt: null, error: null };
  }
  const failed = outcomes.flatMap((outcome) => (outcome.status === 'failed' ? [outcome] : []));
  const first = failed[0];
  if (first === undefined) {
    return { status: 'completed', outcomes, retryAt: null, error: null };
  }
  const retries = failed.flatMap((outcome) => (outcome.retryAt === null ? [] : [outcome.retryAt]));
  const retryAt = retries.length === 0 ? null : Math.min(...retries);
  return { status: 'failed', outcomes, retryAt, error: first.error };
}

/** A thrown error (the database closed under the run) becomes a failed result, never a throw. */
export async function guarded(
  run: Run,
  body: () => Promise<CorpusSyncResult>,
): Promise<CorpusSyncResult> {
  try {
    return await body();
  } catch {
    run.log.error('A corpus sync failed on the local database.');
    return { status: 'failed', outcomes: [], retryAt: null, error: new CorpusStorageError() };
  }
}
