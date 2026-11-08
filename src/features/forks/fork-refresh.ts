// Round 3, the user's item 17 (T11.06 brought forward, PRD 3.5): how each of the viewer's own
// forks (an active row that is owned and a fork) stands against its upstream. A fork is checked
// once its last check is a day old (FORK_STALE_AFTER_MS), with the daily full sync, or whenever
// the person asks (`force`, maybe for one fork). Each check is two requests, sent one after the
// other (fork-compare-api.ts); the stalest fork goes first, and a run checks at most 100. Every
// answer is written at once, so a stopped run keeps what it found. A failed check keeps the last
// status. A rate limit, a network failure, a revoked token, a stop, or fewer than 500 requests
// left in GitHub's window ends the run quietly: the next run goes on. Logs carry counts only.
import {
  GitHubAuthError,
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
import type { Clock } from '@/shared/time/clock';

/** A fork's status is checked again once it is this old: the daily full sync, with some slack. */
export const FORK_STALE_AFTER_MS = 23 * 60 * 60_000;
/** Forks checked in one run at most: 200 requests. */
export const FORK_RUN_MAX = 100;
/** The run ends once GitHub says fewer requests than this are left in its window. */
export const FORK_MIN_REMAINING = 500;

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

/** The forks to check now, the stalest (or never checked) first. */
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
  return due.toSorted((a, b) => checkedAt(a) - checkedAt(b) || a.repo.id - b.repo.id);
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

/** A failure every later request would meet too. */
function endsRun(error: GitHubApiError): boolean {
  return (
    error instanceof GitHubRateLimitError ||
    error instanceof GitHubSecondaryRateLimitError ||
    error instanceof GitHubNetworkError ||
    error instanceof GitHubAuthError
  );
}

type Step = 'checked' | 'failed' | 'checked-last' | 'stop';

/** Checks one fork and writes what GitHub answered; what the run does next. */
async function checkOne(deps: ForkRefreshDeps, target: Target): Promise<Step> {
  const options = deps.signal === undefined ? {} : { signal: deps.signal };
  const compared = await compareForkWithParent(deps.client, target.repo.fullName, options);
  if (!compared.success) {
    return endsRun(compared.error) ? 'stop' : 'failed';
  }
  const at = new Date(deps.clock.now()).toISOString();
  const row = forkStatusRecordSchema.safeParse(rowOf(target.repo, compared.data, at));
  if (!row.success) {
    return 'failed';
  }
  await deps.db.forkStatus.put(row.data);
  const left = compared.data.rateRemaining;
  return left !== null && left < (deps.minRemaining ?? FORK_MIN_REMAINING)
    ? 'checked-last'
    : 'checked';
}

async function runChecks(
  deps: ForkRefreshDeps,
  targets: readonly Target[],
): Promise<ForkRefreshResult> {
  let checked = 0;
  let failed = 0;
  for (const target of targets) {
    const step = deps.signal?.aborted === true ? 'stop' : await checkOne(deps, target);
    checked += step === 'checked' || step === 'checked-last' ? 1 : 0;
    failed += step === 'failed' ? 1 : 0;
    if (step === 'stop' || step === 'checked-last') {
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
    const due = await readTargets(deps.db, deps.clock.now(), options);
    const result = await runChecks(deps, due.slice(0, deps.maxForks ?? FORK_RUN_MAX));
    log.info('Checked the status of own forks.', { ...result });
    return result;
  } catch {
    log.warn('The fork status check could not use the database.');
    return { targets: 0, checked: 0, failed: 0, stopped: true };
  }
}

/** Code review L7 (round 3): a placeholder that shares nothing yet. */
export function runForkRefresh(
  deps: ForkRefreshDeps,
  options: ForkRefreshOptions = {},
): Promise<ForkRefreshResult> {
  return refreshForkStatus(deps, options);
}
