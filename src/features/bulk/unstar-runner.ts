// The unstar runner (T6.07, T6.13): a bulk unstar goes to GitHub, so it runs here and not in the
// local apply. It refuses without the Starring write permission (auth.profile.canWriteStars) or a
// token before any request, then sends one `DELETE` at a time, each in a slot of the write bucket
// every GitHub write shares (T7.23, PRD 3.8: one a second, 60 a minute, 450 an hour), waiting for
// the slot in place; a rate limit answer pauses every writer. Each success writes its local change in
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
import type { GitHubClient } from '@/features/github-api/http-client';
import { starRepo, unstarRepo } from '@/features/github-api/starred-api';
import { WRITE_BUDGET } from '@/features/github-api/write-budget';
import { createWriteThrottle, type WriteThrottle } from '@/features/github-api/write-throttle';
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

/** PRD P6 step 7: at most one star write a second, now the shared bucket's spacing (3.8). */
export const UNSTAR_INTERVAL_MS = WRITE_BUDGET.minIntervalMs;

export interface UnstarDeps extends UndoLogDeps {
  /** The REST client of the stored token; null when there is none. */
  readonly client: () => Promise<GitHubClient | null>;
  /** `auth.profile.canWriteStars`. */
  readonly canWriteStars: boolean;
  /** Waits for a slot of the write bucket; a real timer by default. */
  readonly wait?: ((ms: number) => Promise<void>) | undefined;
  /** The shared write bucket; one on storage.local with this clock and wait by default. */
  readonly throttle?: WriteThrottle;
  /** Stops the run before the next request; the rest is reported as not tried. */
  readonly signal?: AbortSignal;
  readonly onProgress?: (completed: number, total: number) => void;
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
  readonly failed: readonly RepoFailure[];
  readonly notAttempted: readonly number[];
  /** Why the run stopped early; null when it went through. */
  readonly stoppedBy: ActionFailure | null;
}

export interface RestarReport {
  readonly restarred: readonly number[];
  readonly failed: readonly RepoFailure[];
  /** Changed since the unstar (starred again and synced, saved or unsaved): left alone. */
  readonly stale: readonly number[];
  readonly notAttempted: readonly number[];
  readonly stoppedBy: ActionFailure | null;
}

export interface UnstarError {
  readonly code: 'no-permission' | 'no-token' | 'not-unstar' | 'gone';
  readonly messageKey: MessageKey;
}

const NO_PERMISSION: UnstarError = {
  code: 'no-permission',
  messageKey: 'errors.bulk.noStarPermission',
};
const NOT_UNSTAR: UnstarError = { code: 'not-unstar', messageKey: 'errors.messaging.failed' };
const GONE: UnstarError = { code: 'gone', messageKey: 'errors.bulk.undoGone' };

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
  readonly throttle: WriteThrottle;
  readonly deps: UnstarDeps;
}

function runnerOf(db: RepoOrganizerDb, deps: UnstarDeps, client: GitHubClient): Runner {
  const clock = deps.clock ?? systemClock;
  const ctx = userStoreContext(db, deps);
  const throttle =
    deps.throttle ?? createWriteThrottle({ clock, wait: deps.wait, logger: deps.logger });
  return { ctx, clock, client, throttle, deps };
}

/** Sends one write in a slot of the bucket and reports the answer; null when aborted first. */
async function sendWrite(
  runner: Runner,
  write: (options: { readonly signal?: AbortSignal }) => Promise<Result<void, GitHubApiError>>,
): Promise<Result<void, GitHubApiError> | null> {
  const { signal } = runner.deps;
  const slot = await runner.throttle.take({ signal });
  if (slot.kind !== 'granted') {
    return null;
  }
  const result = await write(signal === undefined ? {} : { signal });
  await runner.throttle.report(result);
  return result;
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
  const result = await sendWrite(runner, (options) =>
    unstarRepo(runner.client, item.fullName, options),
  );
  if (result === null) {
    return { ...report, notAttempted: [...report.notAttempted, item.repoId] };
  }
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
    failed: [],
    notAttempted: [],
    stoppedBy: null,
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
  const result = await sendWrite(runner, (options) =>
    starRepo(runner.client, item.fullName, options),
  );
  if (result === null) {
    return { ...report, notAttempted: [...report.notAttempted, item.repoId] };
  }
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
    failed: [],
    stale: [],
    notAttempted: [],
    stoppedBy: null,
  };
  for (const item of entry.restar) {
    report = stopped(runner, report.stoppedBy)
      ? { ...report, notAttempted: [...report.notAttempted, item.repoId] }
      : await restarOne(runner, entry, report, item);
  }
  return ok(report);
}
