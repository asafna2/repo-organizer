// The unstar runner (T6.07, T6.13): a bulk unstar goes to GitHub, so it runs here and not in the
// local apply. It refuses without the Starring write permission (auth.profile.canWriteStars) or a
// token before any request, then sends one `DELETE` at a time, at most one a second (PRD P6 step
// 7; from P7 the shared write bucket of 3.8 takes over). Each success writes its local change in
// its own transaction (unstar-local.ts), so the database matches GitHub even when the run stops
// half way. A refused repository is reported and the run goes on; a refusal that every later
// request would meet too (401, 403: no permission, a rate limit, no network) stops it, and the
// rest is reported as not tried. Undo stars again with `PUT` and no body (so Content-Length 0,
// GNF Q3), one a second; GitHub then shows a new star date (A9), which the preview says.
import {
  GitHubAuthError,
  GitHubHttpError,
  GitHubNetworkError,
  GitHubRateLimitError,
  GitHubSecondaryRateLimitError,
  type GitHubApiError,
} from '@/features/github-api/errors';
import type { SyncLock } from '@/features/corpus/sync-lock';
import type { GitHubClient } from '@/features/github-api/http-client';
import { starRepo, unstarRepo } from '@/features/github-api/starred-api';
import { githubFailure, NO_TOKEN, type ActionFailure } from '@/features/saved/star-repo';
import type { RepoOrganizerDb } from '@/shared/db/db';
import type { RestarItem, UndoEntry } from '@/shared/db/undo-types';
import { userStoreContext, type UserStoreContext } from '@/shared/db/user-store';
import type { MessageKey } from '@/shared/i18n/en';
import { err, ok, type Result } from '@/shared/result';
import { systemClock, type Clock } from '@/shared/time/clock';
import type { BulkPlan, PlanStep } from './bulk-types';
import { patchesOf, recordUnstar, settleRepo, stillAsLeft } from './unstar-local';
import { isExpired, type UndoLogDeps } from './undo-log';

/** PRD P6 step 7: at most one star write a second. */
export const UNSTAR_INTERVAL_MS = 1000;

export interface UnstarDeps extends UndoLogDeps {
  /** The REST client of the stored token; null when there is none. */
  readonly client: () => Promise<GitHubClient | null>;
  /** `auth.profile.canWriteStars`. */
  readonly canWriteStars: boolean;
  /** Waits between requests; a real timer by default. */
  readonly wait?: ((ms: number) => Promise<void>) | undefined;
  /** Stops the run before the next request; the rest is reported as not tried. */
  readonly signal?: AbortSignal;
  readonly onProgress?: (completed: number, total: number) => void;
  /** One run or undo at a time (review M2); `bulk-stars` over Web Locks by default. */
  readonly lock?: SyncLock;
}

export interface RepoFailure {
  readonly repoId: number;
  readonly fullName: string;
  readonly failure: ActionFailure;
}

export interface UnstarReport {
  /** The undo entry of the run; null when nothing was unstarred. */
  readonly entryId: string | null;
  readonly done: readonly number[];
  /** Unstarred on GitHub, but the local change could not be written: the run stopped there. */
  readonly unrecorded: readonly number[];
  /** No longer starred here when the run came to them: left as they are, with no undo. */
  readonly notStarred: readonly number[];
  readonly failed: readonly RepoFailure[];
  readonly notAttempted: readonly number[];
  /** Why the run stopped early; null when it went through or was cancelled. */
  readonly stoppedBy: ActionFailure | null;
  /** The signal stopped the run; the rest is in `notAttempted`. */
  readonly cancelled: boolean;
}

export interface RestarReport {
  readonly restarred: readonly number[];
  /** Starred again on GitHub, but the local state could not be written: the undo stopped there. */
  readonly unrecorded: readonly number[];
  readonly failed: readonly RepoFailure[];
  /** Changed since the unstar (starred again and synced, saved or unsaved): left alone. */
  readonly stale: readonly number[];
  readonly notAttempted: readonly number[];
  readonly stoppedBy: ActionFailure | null;
  /** The signal stopped the undo; the rest is in `notAttempted` and stays in the entry. */
  readonly cancelled: boolean;
}

export interface UnstarError {
  /** `busy`: another unstar run or undo is going (review M2). */
  readonly code: 'no-permission' | 'no-token' | 'not-unstar' | 'gone' | 'busy';
  readonly messageKey: MessageKey;
}

const NO_PERMISSION: UnstarError = {
  code: 'no-permission',
  messageKey: 'errors.bulk.noStarPermission',
};
const NOT_UNSTAR: UnstarError = { code: 'not-unstar', messageKey: 'errors.messaging.failed' };
const GONE: UnstarError = { code: 'gone', messageKey: 'errors.bulk.undoGone' };

function waitFor(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

/** Waits so that requests start at most once every UNSTAR_INTERVAL_MS. */
function createPacer(clock: Clock, wait: (ms: number) => Promise<void>): () => Promise<void> {
  let last: number | null = null;
  return async () => {
    const delay = last === null ? 0 : last + UNSTAR_INTERVAL_MS - clock.now();
    if (delay > 0) {
      await wait(delay);
    }
    last = clock.now();
  };
}

/** A refusal every later request would meet too; what the report says about it. */
function stopOf(error: GitHubApiError): ActionFailure | null {
  if (error instanceof GitHubHttpError) {
    return error.status === 403 ? { messageKey: 'errors.bulk.noStarPermission' } : null;
  }
  const stops =
    error instanceof GitHubAuthError ||
    error instanceof GitHubRateLimitError ||
    error instanceof GitHubSecondaryRateLimitError ||
    error instanceof GitHubNetworkError;
  return stops ? { messageKey: error.messageKey } : null;
}

async function readyClient(deps: UnstarDeps): Promise<Result<GitHubClient, UnstarError>> {
  if (!deps.canWriteStars) {
    return err(NO_PERMISSION);
  }
  const client = await deps.client();
  return client === null ? err({ code: 'no-token', messageKey: NO_TOKEN.messageKey }) : ok(client);
}

interface Runner {
  readonly ctx: UserStoreContext;
  readonly clock: Clock;
  readonly client: GitHubClient;
  readonly pace: () => Promise<void>;
  readonly deps: UnstarDeps;
}

function runnerOf(db: RepoOrganizerDb, deps: UnstarDeps, client: GitHubClient): Runner {
  const clock = deps.clock ?? systemClock;
  const ctx = userStoreContext(db, deps);
  return { ctx, clock, client, pace: createPacer(clock, deps.wait ?? waitFor), deps };
}

function stopped(runner: Runner, stoppedBy: ActionFailure | null): boolean {
  return stoppedBy !== null || runner.deps.signal?.aborted === true;
}

async function unstarOne(
  runner: Runner,
  report: UnstarReport,
  item: RestarItem,
  keepSaved: boolean,
): Promise<UnstarReport> {
  await runner.pace();
  const signal = runner.deps.signal === undefined ? {} : { signal: runner.deps.signal };
  const result = await unstarRepo(runner.client, item.fullName, signal);
  if (!result.success) {
    const failure = githubFailure(result.error, 'errors.bulk.unstarFailed');
    const failed = [...report.failed, { ...item, failure }];
    return { ...report, failed, stoppedBy: stopOf(result.error) };
  }
  const recorded = await recordUnstar(runner.ctx, runner.clock, report.entryId, item, keepSaved);
  return recorded.success
    ? { ...report, entryId: recorded.data, done: [...report.done, item.repoId] }
    : { ...report, failed: [...report.failed, { ...item, failure: recorded.error }] };
}

function unstarStepOf(plan: BulkPlan): (PlanStep & { readonly keepSaved: boolean }) | null {
  const [step] = plan.steps;
  return step?.action.kind === 'unstar' && plan.steps.length === 1
    ? { ...step, keepSaved: step.action.keepSaved }
    : null;
}

/** Unstars the repositories of an unstar plan on GitHub; see the file comment. */
export async function runUnstar(
  db: RepoOrganizerDb,
  plan: BulkPlan,
  deps: UnstarDeps,
): Promise<Result<UnstarReport, UnstarError>> {
  const step = unstarStepOf(plan);
  if (step === null) {
    return err(NOT_UNSTAR);
  }
  const client = await readyClient(deps);
  if (!client.success) {
    return client;
  }
  const runner = runnerOf(db, deps, client.data);
  let report: UnstarReport = {
    entryId: null,
    done: [],
    unrecorded: [],
    notStarred: [],
    failed: [],
    notAttempted: [],
    stoppedBy: null,
    cancelled: false,
  };
  for (const [index, change] of step.changes.entries()) {
    report = stopped(runner, report.stoppedBy)
      ? { ...report, notAttempted: [...report.notAttempted, change.repoId] }
      : await unstarOne(runner, report, change, step.keepSaved);
    deps.onProgress?.(index + 1, step.changes.length);
  }
  return ok(report);
}

async function restarOne(
  runner: Runner,
  entry: UndoEntry,
  report: RestarReport,
  item: RestarItem,
): Promise<RestarReport> {
  const { ctx } = runner;
  if (!(await stillAsLeft(ctx.db, patchesOf(entry, item.repoId)))) {
    await settleRepo(ctx, entry.id, item.repoId, false);
    return { ...report, stale: [...report.stale, item.repoId] };
  }
  await runner.pace();
  const signal = runner.deps.signal === undefined ? {} : { signal: runner.deps.signal };
  const result = await starRepo(runner.client, item.fullName, signal);
  if (!result.success) {
    const failure = githubFailure(result.error, 'errors.bulk.restarFailed');
    const failed = [...report.failed, { ...item, failure }];
    return { ...report, failed, stoppedBy: stopOf(result.error) };
  }
  const settled = await settleRepo(ctx, entry.id, item.repoId, true);
  return settled.success
    ? { ...report, restarred: [...report.restarred, item.repoId] }
    : { ...report, failed: [...report.failed, { ...item, failure: settled.error }] };
}

/** Undoes an unstar entry: stars again on GitHub, then writes the local state back. */
export async function undoUnstar(
  db: RepoOrganizerDb,
  entryId: string,
  deps: UnstarDeps,
): Promise<Result<RestarReport, UnstarError>> {
  const entry = await db.undoLog.get(entryId);
  if (entry === undefined || isExpired(entry, (deps.clock ?? systemClock).now())) {
    return err(GONE);
  }
  if (entry.restar.length === 0) {
    return err(NOT_UNSTAR);
  }
  const client = await readyClient(deps);
  if (!client.success) {
    return client;
  }
  const runner = runnerOf(db, deps, client.data);
  let report: RestarReport = {
    restarred: [],
    unrecorded: [],
    failed: [],
    stale: [],
    notAttempted: [],
    stoppedBy: null,
    cancelled: false,
  };
  for (const item of entry.restar) {
    report = stopped(runner, report.stoppedBy)
      ? { ...report, notAttempted: [...report.notAttempted, item.repoId] }
      : await restarOne(runner, entry, report, item);
  }
  return ok(report);
}
