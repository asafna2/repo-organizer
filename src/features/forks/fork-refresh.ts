// Round 3, the user's item 17 (T11.06 brought forward, PRD 3.5): how each of the viewer's own
// forks (an active row that is owned and a fork) stands against its upstream. A fork is checked
// once its last check is a day old (FORK_STALE_AFTER_MS), with the daily full sync, or whenever
// the person asks (`force`, maybe for one fork). Each check is two requests, sent one after the
// other (fork-compare-api.ts); the fork tried longest ago goes first, and a run checks at most
// 100. Every answer is written at once, so a stopped run keeps what it found. Security review
// LOW-3 (round 3): a failed check (an error answer, a timeout, a refused redirect after a rename,
// a throw) fails that fork only: it keeps its last status, gets an attempt time, which puts it at
// the back of the next run, and the run goes on with the next fork. A rate limit, a revoked
// token, a stop, three network failures in a row (an offline machine), or fewer than 500 requests
// left in GitHub's window after any answer, a failed one too, ends the run quietly; the next run
// starts again from the fork tried longest ago. Code review L6: the status of a repository that is
// no longer an own fork is pruned. Code review L7: the daily sync and "Check now" share one run in
// flight (`runForkRefresh`). Logs carry counts only.
import {
  GitHubAuthError,
  GitHubHttpError,
  GitHubNetworkError,
  GitHubRateLimitError,
  GitHubSecondaryRateLimitError,
  type GitHubApiError,
} from '@/features/github-api/errors';
import { compareForkWithParent, type ForkComparison } from '@/features/github-api/fork-compare-api';
import type { GitHubClient } from '@/features/github-api/http-client';
import type { RepoOrganizerDb } from '@/shared/db/db';
import { forkStatusRecordSchema } from '@/shared/db/schema';
import type { ForkStatus, Repo } from '@/shared/db/types';
import { logger as sharedLogger, type Logger } from '@/shared/logger';
import type { Result } from '@/shared/result';
import type { Clock } from '@/shared/time/clock';

/** A fork's status is checked again once it is this old: the daily full sync, with some slack. */
export const FORK_STALE_AFTER_MS = 23 * 60 * 60_000;
/** Forks checked in one run at most: 200 requests. */
export const FORK_RUN_MAX = 100;
/** The run ends once GitHub says fewer requests than this are left in its window. */
export const FORK_MIN_REMAINING = 500;
/** Network failures in a row that end a run: the machine is likely offline. */
export const FORK_NETWORK_FAILURES_MAX = 3;

export interface ForkRefreshDeps {
  readonly db: RepoOrganizerDb;
  readonly client: GitHubClient;
  readonly clock: Clock;
  readonly logger?: Logger;
  readonly signal?: AbortSignal;
  /** Forks checked in one run at most; FORK_RUN_MAX by default. */
  readonly maxForks?: number;
  /** FORK_MIN_REMAINING by default. */
  readonly minRemaining?: number;
}

export interface ForkRefreshOptions {
  /** Checks fresh forks too (the person asked). */
  readonly force?: boolean;
  /** Only these forks. */
  readonly repoIds?: readonly number[];
}

export interface ForkRefreshResult {
  readonly targets: number;
  readonly checked: number;
  readonly failed: number;
  /** A rate limit, a low budget, a failure every request would meet, or a stop ended it early. */
  readonly stopped: boolean;
}

interface Target {
  readonly repo: Repo;
  readonly last: ForkStatus | undefined;
}

function isOwnFork(row: Repo): boolean {
  return row.status === 'active' && row.sources.owned && row.isFork;
}

function checkedAt(target: Target): number {
  return target.last === undefined ? Number.NEGATIVE_INFINITY : Date.parse(target.last.checkedAt);
}

/** When a check was last tried (LOW-3): a failed try, else the last check. */
function triedAt(target: Target): number {
  const tried = target.last?.attemptedAt;
  return tried === undefined ? checkedAt(target) : Date.parse(tried);
}

/** The forks to check now, the one tried longest ago (or never) first. */
async function readTargets(
  db: RepoOrganizerDb,
  now: number,
  options: ForkRefreshOptions,
): Promise<readonly Target[]> {
  const { repoIds } = options;
  const rows = await db.repos
    .filter((row) => isOwnFork(row) && (repoIds === undefined || repoIds.includes(row.id)))
    .toArray();
  const lasts = await db.forkStatus.bulkGet(rows.map((row) => row.id));
  const all = rows.map((repo, index) => ({ repo, last: lasts[index] }));
  const due =
    options.force === true
      ? all
      : all.filter((target) => now - checkedAt(target) >= FORK_STALE_AFTER_MS);
  return due.toSorted((a, b) => triedAt(a) - triedAt(b) || a.repo.id - b.repo.id);
}

/** Code review L6 (round 3): no status stays for a repository that is not an own fork. */
async function pruneOthers(db: RepoOrganizerDb): Promise<void> {
  await db.transaction('rw', db.repos, db.forkStatus, async () => {
    const own: ReadonlySet<number> = new Set(await db.repos.filter(isOwnFork).primaryKeys());
    await db.forkStatus.filter((row) => !own.has(row.repoId)).delete();
  });
}

function rowOf(repo: Repo, comparison: ForkComparison, at: string): ForkStatus {
  const { parentFullName, state, aheadBy, behindBy } = comparison;
  const parentKey = parentFullName === null ? null : parentFullName.toLowerCase();
  return {
    repoId: repo.id,
    fullName: repo.fullName,
    parentFullName,
    parentKey,
    state,
    aheadBy,
    behindBy,
    checkedAt: at,
  };
}

/** A failure every later request would meet too, or the caller's stop. */
function endsRun(error: GitHubApiError): boolean {
  return (
    error instanceof GitHubRateLimitError ||
    error instanceof GitHubSecondaryRateLimitError ||
    error instanceof GitHubAuthError ||
    (error instanceof GitHubNetworkError && error.aborted)
  );
}

interface Outcome {
  readonly step: 'checked' | 'failed' | 'stop';
  /** `x-ratelimit-remaining` of the last answer, a failed one too, or null. */
  readonly left: number | null;
  /** A timeout, a refused redirect or no network. */
  readonly network: boolean;
}

const STOP: Outcome = { step: 'stop', left: null, network: false };

/** The comparison, or null when the check threw (a branch name `encodeURIComponent` refuses). */
async function compareOrNull(
  deps: ForkRefreshDeps,
  target: Target,
): Promise<Result<ForkComparison, GitHubApiError> | null> {
  const options = deps.signal === undefined ? {} : { signal: deps.signal };
  try {
    return await compareForkWithParent(deps.client, target.repo.fullName, options);
  } catch {
    return null;
  }
}

/** LOW-3: a fork whose check failed keeps its status, with the time of the try. */
async function markTried(deps: ForkRefreshDeps, target: Target, at: string): Promise<void> {
  const row = forkStatusRecordSchema.safeParse({ ...target.last, attemptedAt: at });
  if (target.last !== undefined && row.success) {
    await deps.db.forkStatus.put(row.data);
  }
}

function failedOutcome(error: GitHubApiError | null): Outcome {
  return {
    step: 'failed',
    left: error instanceof GitHubHttpError ? error.rateRemaining : null,
    network: error instanceof GitHubNetworkError,
  };
}

/** Checks one fork and writes what GitHub answered, or the time of a failed try. */
async function checkOne(deps: ForkRefreshDeps, target: Target): Promise<Outcome> {
  const at = new Date(deps.clock.now()).toISOString();
  const compared = await compareOrNull(deps, target);
  if (compared === null || !compared.success) {
    const error = compared === null ? null : compared.error;
    if (error !== null && endsRun(error)) {
      return STOP;
    }
    await markTried(deps, target, at);
    return failedOutcome(error);
  }
  const left = compared.data.rateRemaining;
  const row = forkStatusRecordSchema.safeParse(rowOf(target.repo, compared.data, at));
  if (!row.success) {
    await markTried(deps, target, at);
    return { step: 'failed', left, network: false };
  }
  await deps.db.forkStatus.put(row.data);
  return { step: 'checked', left, network: false };
}

async function runChecks(
  deps: ForkRefreshDeps,
  targets: readonly Target[],
): Promise<ForkRefreshResult> {
  const floor = deps.minRemaining ?? FORK_MIN_REMAINING;
  let checked = 0;
  let failed = 0;
  let offline = 0;
  for (const target of targets) {
    const outcome = deps.signal?.aborted === true ? STOP : await checkOne(deps, target);
    checked += outcome.step === 'checked' ? 1 : 0;
    failed += outcome.step === 'failed' ? 1 : 0;
    offline = outcome.network ? offline + 1 : 0;
    const low = outcome.left !== null && outcome.left < floor;
    if (outcome.step === 'stop' || low || offline >= FORK_NETWORK_FAILURES_MAX) {
      return { targets: targets.length, checked, failed, stopped: true };
    }
  }
  return { targets: targets.length, checked, failed, stopped: false };
}

/** Checks the own forks that are due (see the file comment); never throws. */
export async function refreshForkStatus(
  deps: ForkRefreshDeps,
  options: ForkRefreshOptions = {},
): Promise<ForkRefreshResult> {
  const log = deps.logger ?? sharedLogger;
  try {
    await pruneOthers(deps.db);
    const due = await readTargets(deps.db, deps.clock.now(), options);
    const result = await runChecks(deps, due.slice(0, deps.maxForks ?? FORK_RUN_MAX));
    log.info('Checked the status of own forks.', { ...result });
    return result;
  } catch {
    log.warn('The fork status check could not use the database.');
    return { targets: 0, checked: 0, failed: 0, stopped: true };
  }
}

let inFlight: Promise<ForkRefreshResult> | null = null;

/**
 * Code review L7 (round 3): one fork run at a time in the worker. The daily sync and "Check now"
 * both start their runs here, and an asker that comes while a run is in flight joins it, whatever
 * it asked for, so no fork is asked twice at once.
 */
export function runForkRefresh(
  deps: ForkRefreshDeps,
  options: ForkRefreshOptions = {},
): Promise<ForkRefreshResult> {
  if (inFlight !== null) {
    return inFlight;
  }
  const run = refreshForkStatus(deps, options);
  inFlight = run;
  void run.finally(() => {
    inFlight = inFlight === run ? null : inFlight;
  });
  return run;
}
