// One star write of a bulk unstar or its undo (Phase 6 logic review M1, M2, L2), and what it means
// for the run. A write never carries the user's signal: once sent, its answer is waited for, so
// what GitHub did is always known and recorded. When the answer is lost (a timeout, the network),
// GitHub is asked whether the repository is starred; when that cannot be asked either, a request
// that costs nothing (`GET /rate_limit`) tells a repository GitHub cannot reach under its name
// (renamed or moved: the client refuses redirects) from a network that is down, which stops the
// run. A 403 stops the run only while no write of the run went through yet (then it is the
// permission), or after MAX_FORBIDDEN_STREAK in a row; otherwise it is about that repository.
// One run or undo goes at a time: the `bulk-stars` lock, over Web Locks or the storage lease.
//
// The hourly cap (review L5): since T7.23 the runner takes the slot of each write from the
// bucket every GitHub write shares (github-api/write-throttle.ts: one a second, 60 a minute and
// 450 an hour, below the roughly 500 an hour of GitHub's content-creation limit, PRD 3.8), and
// each answer reports to it, so a rate limit pauses every writer. A secondary limit still stops
// the run, and the rest is reported as not tried, ready for a later run. The confirmation's time
// estimate comes from the same bucket (UnstarConfirm.tsx, `estimateWaitMs`).
import { createSyncLock, type SyncLock } from '@/features/corpus/sync-lock';
import {
  GitHubAuthError,
  GitHubHttpError,
  GitHubNetworkError,
  GitHubRateLimitError,
  GitHubSecondaryRateLimitError,
  type GitHubApiError,
} from '@/features/github-api/errors';
import type { GitHubClient } from '@/features/github-api/http-client';
import { fetchRateBudget } from '@/features/github-api/rate-budget';
import { isRepoStarred, starRepo, unstarRepo } from '@/features/github-api/starred-api';
import { githubFailure, type ActionFailure } from '@/features/saved/star-repo';
import type { MessageKey } from '@/shared/i18n/en';

/** The lock name of bulk star writes, and the storage.local key of its fallback lease. */
export const BULK_STARS_LOCK = 'bulk-stars';
export const BULK_STARS_LOCK_KEY = 'bulk.lock';

/** A 403 after a write went through stops the run once it comes this many times in a row. */
export const MAX_FORBIDDEN_STREAK = 3;

export function bulkStarsLock(lock: SyncLock | undefined): SyncLock {
  return lock ?? createSyncLock({ name: BULK_STARS_LOCK, key: BULK_STARS_LOCK_KEY });
}

export type StarWriteKind = 'unstar' | 'star';

/**
 * `applied`: GitHub has the wanted state. `refused`: GitHub answered no. `lost`: the answer was
 * lost and GitHub says the write did not apply. `moved`: GitHub cannot reach the repository under
 * this name. `unknown`: GitHub cannot be reached, so nobody knows.
 */
export type StarWrite =
  | { readonly kind: 'applied' }
  | { readonly kind: 'refused'; readonly error: GitHubApiError }
  | { readonly kind: 'lost' }
  | { readonly kind: 'moved' }
  | { readonly kind: 'unknown' };

export type FailedWrite = Exclude<StarWrite, { readonly kind: 'applied' }>;

const APPLIED: StarWrite = { kind: 'applied' };

async function reachable(client: GitHubClient): Promise<boolean> {
  return (await fetchRateBudget(client)).success;
}

/** After a lost answer: whether the wanted state is there, asked of GitHub. */
async function settleLost(
  client: GitHubClient,
  kind: StarWriteKind,
  fullName: string,
): Promise<StarWrite> {
  const starred = await isRepoStarred(client, fullName);
  if (starred.success) {
    return starred.data === (kind === 'star') ? APPLIED : { kind: 'lost' };
  }
  if (!(starred.error instanceof GitHubNetworkError)) {
    return { kind: 'refused', error: starred.error };
  }
  return (await reachable(client)) ? { kind: 'moved' } : { kind: 'unknown' };
}

/** Sends one DELETE (unstar) or PUT (star) without the user's signal, and settles its outcome. */
export async function writeStar(
  client: GitHubClient,
  kind: StarWriteKind,
  fullName: string,
): Promise<StarWrite> {
  const sent =
    kind === 'unstar' ? await unstarRepo(client, fullName) : await starRepo(client, fullName);
  if (sent.success) {
    return APPLIED;
  }
  return sent.error instanceof GitHubNetworkError
    ? settleLost(client, kind, fullName)
    : { kind: 'refused', error: sent.error };
}

export function isForbidden(write: FailedWrite): boolean {
  return (
    write.kind === 'refused' && write.error instanceof GitHubHttpError && write.error.status === 403
  );
}

/** What the report says about a failed write; an unexpected status uses `httpKey`. */
export function failureOfWrite(write: FailedWrite, httpKey: MessageKey): ActionFailure {
  switch (write.kind) {
    case 'refused':
      return githubFailure(write.error, httpKey);
    case 'lost':
      return githubFailure(new GitHubNetworkError(false), httpKey);
    case 'moved':
      return { messageKey: 'errors.bulk.repoMoved' };
    case 'unknown':
      return { messageKey: 'errors.bulk.outcomeUnknown' };
  }
}

export interface WriteRun {
  /** A write of this run went through, so the token can write stars. */
  readonly wrote: boolean;
  /** The 403s in a row so far, this one included. */
  readonly forbidden: number;
}

function stopOfRefusal(error: GitHubApiError, run: WriteRun): ActionFailure | null {
  if (error instanceof GitHubHttpError) {
    const permission =
      error.status === 403 && (!run.wrote || run.forbidden >= MAX_FORBIDDEN_STREAK);
    return permission ? { messageKey: 'errors.bulk.noStarPermission' } : null;
  }
  const stops =
    error instanceof GitHubAuthError ||
    error instanceof GitHubRateLimitError ||
    error instanceof GitHubSecondaryRateLimitError ||
    error instanceof GitHubNetworkError;
  return stops ? { messageKey: error.messageKey } : null;
}

/** A failure every later write would meet too, so the run stops; null when it goes on. */
export function stopOfWrite(write: FailedWrite, run: WriteRun): ActionFailure | null {
  switch (write.kind) {
    case 'refused':
      return stopOfRefusal(write.error, run);
    case 'unknown':
      return { messageKey: 'errors.github.network' };
    default:
      return null;
  }
}

export interface RepoFailure {
  readonly repoId: number;
  readonly fullName: string;
  readonly failure: ActionFailure;
}

/** What the run and the undo reports share. */
export interface LoopReport {
  readonly failed: readonly RepoFailure[];
  readonly notAttempted: readonly number[];
  readonly stoppedBy: ActionFailure | null;
  readonly cancelled: boolean;
}

/** A report on its way through the loop, with what the 403 rule needs. */
export interface Loop<R extends LoopReport> extends WriteRun {
  readonly report: R;
}

export function startLoop<R extends LoopReport>(report: R): Loop<R> {
  return { report, wrote: false, forbidden: 0 };
}

/** Whether the loop must send nothing more: a stop, or the user's cancel. */
export function halted(report: LoopReport, signal: AbortSignal | undefined): boolean {
  return report.stoppedBy !== null || signal?.aborted === true;
}

/** The repository is not tried; a stop that is not a refusal is the user's cancel. */
export function skipped<R extends LoopReport>(
  loop: Loop<R>,
  repoId: number,
  signal: AbortSignal | undefined,
): Loop<R> {
  const { report } = loop;
  const cancelled = report.cancelled || (report.stoppedBy === null && signal?.aborted === true);
  return {
    ...loop,
    report: { ...report, notAttempted: [...report.notAttempted, repoId], cancelled },
  };
}

/** A write went through: the token can write stars, and the 403 streak ends. */
export function wroteOne<R extends LoopReport>(loop: Loop<R>): Loop<R> {
  return { ...loop, wrote: true, forbidden: 0 };
}

export function failedWrite<R extends LoopReport>(
  loop: Loop<R>,
  item: { readonly repoId: number; readonly fullName: string },
  write: FailedWrite,
  httpKey: MessageKey,
): Loop<R> {
  const forbidden = isForbidden(write) ? loop.forbidden + 1 : 0;
  const failed = [...loop.report.failed, { ...item, failure: failureOfWrite(write, httpKey) }];
  const stoppedBy = stopOfWrite(write, { wrote: loop.wrote, forbidden });
  return { ...loop, forbidden, report: { ...loop.report, failed, stoppedBy } };
}

/** Resolves when `task` settles or `signal` aborts, whichever comes first (the wait, M1). */
export function untilAborted(task: Promise<void>, signal: AbortSignal | undefined): Promise<void> {
  if (signal === undefined || signal.aborted) {
    return signal === undefined ? task : Promise.resolve();
  }
  return new Promise<void>((resolve, reject) => {
    const onAbort = () => {
      resolve();
    };
    signal.addEventListener('abort', onAbort, { once: true });
    task.then(
      () => {
        signal.removeEventListener('abort', onAbort);
        resolve();
      },
      (error: unknown) => {
        signal.removeEventListener('abort', onAbort);
        reject(error instanceof Error ? error : new Error('The wait failed.'));
      },
    );
  });
}
