// The unstar runner (T6.07, T6.13): a bulk unstar goes to GitHub, so it runs here and not in the
// local apply. It refuses without the Starring write permission (auth.profile.canWriteStars) or a
// token before any request, and while another run or undo holds the `bulk-stars` lock (review
// M2), then sends one `DELETE` at a time, each in a slot of the write bucket every GitHub write
// shares (T7.23, PRD 3.8: one a second, 60 a minute, 450 an hour); every answer reports to the
// bucket, so a rate limit pauses every writer. A repository that is no longer starred here gets
// no DELETE. Each success writes its local change in its own transaction (unstar-local.ts), so
// the database matches GitHub even when the run stops half way; when that write fails, the run
// stops there and names the repository (review H1). A write never carries the user's signal,
// which is checked during the wait for a slot and again before each write (review M1,
// star-write.ts). A refused repository is reported and the run goes on; a refusal that every
// later request would meet too (401, a 403 before any write went through, a rate limit, no
// network) stops it, and the rest is reported as not tried. Undo stars again with `PUT` and no
// body (so Content-Length 0, GNF Q3), in the same bucket, under the row's current name; GitHub
// then shows a new star date (A9), which the preview says.
import type { SyncLock } from '@/features/corpus/sync-lock';
import type { GitHubClient } from '@/features/github-api/http-client';
import { WRITE_BUDGET } from '@/features/github-api/write-budget';
import {
  createWriteThrottle,
  reportingWrites,
  type WriteThrottle,
} from '@/features/github-api/write-throttle';
import { NO_TOKEN, type ActionFailure } from '@/features/saved/star-repo';
import type { RepoOrganizerDb } from '@/shared/db/db';
import type { RecordPatch, RestarItem, UndoEntry } from '@/shared/db/undo-types';
import { userStoreContext, type UserStoreContext } from '@/shared/db/user-store';
import type { MessageKey } from '@/shared/i18n/en';
import { err, ok, type Result } from '@/shared/result';
import { systemClock, type Clock } from '@/shared/time/clock';
import type { BulkPlan, PlanStep } from './bulk-types';
import {
  bulkStarsLock,
  failedWrite,
  halted,
  skipped,
  startLoop,
  untilAborted,
  writeStar,
  wroteOne,
  type Loop,
  type RepoFailure,
} from './star-write';
import { isStarredHere, recordUnstar, settleRepo, stillAsLeft } from './unstar-local';
import { entryItems, isExpired, needsGitHub, type UndoLogDeps } from './undo-log';

export type { RepoFailure } from './star-write';

/** PRD P6 step 7: at most one star write a second; the shared bucket's spacing since T7.23. */
export const UNSTAR_INTERVAL_MS = WRITE_BUDGET.minIntervalMs;

/** Code review M6: a wait for a slot longer than this is told to the page, with when it ends. */
export const WAIT_NOTICE_MS = 10_000;

export interface UnstarDeps extends UndoLogDeps {
  /** The write client of the stored token (no secondary retry in place); null without one. */
  readonly client: () => Promise<GitHubClient | null>;
  /** `auth.profile.canWriteStars`. */
  readonly canWriteStars: boolean;
  /** Waits for a slot of the write bucket; a real timer by default. */
  readonly wait?: ((ms: number) => Promise<void>) | undefined;
  /**
   * The shared write bucket (T7.23); one on storage.local with this clock and wait by default.
   * Each request waits for one of its slots; the wait ends early, with no slot, once `signal`
   * aborts, and the runner checks the signal again before it sends.
   */
  readonly throttle?: WriteThrottle | undefined;
  /** Stops the run before the next request; the rest is reported as not tried. */
  readonly signal?: AbortSignal;
  readonly onProgress?: (completed: number, total: number) => void;
  /**
   * Code review M6: when the next slot is more than WAIT_NOTICE_MS away, the time it is due (the
   * bucket's clock); null once the run has its slot again.
   */
  readonly onWaiting?: (retryAt: number | null) => void;
  /** One run or undo at a time (review M2); `bulk-stars` over Web Locks by default. */
  readonly lock?: SyncLock;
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
const BUSY: UnstarError = { code: 'busy', messageKey: 'errors.bulk.busy' };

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
  const throttle =
    deps.throttle ?? createWriteThrottle({ clock, wait: deps.wait, logger: deps.logger });
  const onWait = (retryAt: number, waitMs: number): void => {
    if (waitMs > WAIT_NOTICE_MS) {
      deps.onWaiting?.(retryAt);
    }
  };
  const pace = async (): Promise<void> => {
    await throttle.take({ signal: deps.signal, onWait });
    deps.onWaiting?.(null);
  };
  // Each PUT and DELETE reports its answer to the bucket (T7.23).
  return { ctx, clock, client: reportingWrites(client, throttle), pace, deps };
}

/**
 * Waits for a slot of the write bucket; false when the user cancelled meanwhile (review M1), so
 * nothing is sent: an aborted wait ends without a slot.
 */
async function paced(runner: Runner): Promise<boolean> {
  await untilAborted(runner.pace(), runner.deps.signal);
  return runner.deps.signal?.aborted !== true;
}

/** Runs `task` under the `bulk-stars` lock; `busy` while another run or undo holds it. */
async function exclusive<T>(
  deps: UnstarDeps,
  task: () => Promise<T>,
): Promise<Result<T, UnstarError>> {
  const outcome = await bulkStarsLock(deps.lock).runExclusive(task);
  return outcome.acquired ? ok(outcome.value) : err(BUSY);
}

/** After a DELETE went through: the local change, or why there is none (H1, M2). */
async function recordDone(
  runner: Runner,
  loop: Loop<UnstarReport>,
  item: RestarItem,
  keepSaved: boolean,
): Promise<Loop<UnstarReport>> {
  const { report } = loop;
  const recorded = await recordUnstar(runner.ctx, runner.clock, report.entryId, item, keepSaved);
  if (!recorded.success) {
    const unrecorded = [...report.unrecorded, item.repoId];
    const stoppedBy = { messageKey: recorded.error.messageKey };
    return { ...loop, report: { ...report, unrecorded, stoppedBy } };
  }
  const { entryId, recorded: wrote } = recorded.data;
  return {
    ...loop,
    report: wrote
      ? { ...report, entryId, done: [...report.done, item.repoId] }
      : { ...report, notStarred: [...report.notStarred, item.repoId] },
  };
}

async function unstarOne(
  runner: Runner,
  loop: Loop<UnstarReport>,
  item: RestarItem,
  keepSaved: boolean,
): Promise<Loop<UnstarReport>> {
  const { report } = loop;
  if (!(await isStarredHere(runner.ctx.db, item.repoId))) {
    return { ...loop, report: { ...report, notStarred: [...report.notStarred, item.repoId] } };
  }
  if (!(await paced(runner))) {
    return skipped(loop, item.repoId, runner.deps.signal);
  }
  const write = await writeStar(runner.client, 'unstar', item.fullName);
  return write.kind === 'applied'
    ? recordDone(runner, wroteOne(loop), item, keepSaved)
    : failedWrite(loop, item, write, 'errors.bulk.unstarFailed');
}

function unstarStepOf(plan: BulkPlan): (PlanStep & { readonly keepSaved: boolean }) | null {
  const [step] = plan.steps;
  return step?.action.kind === 'unstar' && plan.steps.length === 1
    ? { ...step, keepSaved: step.action.keepSaved }
    : null;
}

const EMPTY_UNSTAR: UnstarReport = {
  entryId: null,
  done: [],
  unrecorded: [],
  notStarred: [],
  failed: [],
  notAttempted: [],
  stoppedBy: null,
  cancelled: false,
};

async function unstarAll(
  runner: Runner,
  step: PlanStep & { readonly keepSaved: boolean },
): Promise<UnstarReport> {
  const { signal, onProgress } = runner.deps;
  let loop = startLoop(EMPTY_UNSTAR);
  for (const [index, change] of step.changes.entries()) {
    loop = halted(loop.report, signal)
      ? skipped(loop, change.repoId, signal)
      : await unstarOne(runner, loop, change, step.keepSaved);
    onProgress?.(index + 1, step.changes.length);
  }
  return loop.report;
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
  return exclusive(deps, () => unstarAll(runner, step));
}

/** The PUT goes to the row's current name: a sync or a refresh may have learned a new one (L2). */
async function currentItem(db: RepoOrganizerDb, item: RestarItem): Promise<RestarItem> {
  const row = await db.repos.get(item.repoId);
  return { repoId: item.repoId, fullName: row?.fullName ?? item.fullName };
}

/** After a PUT went through: the local state back, or the stop when it cannot be written (H1). */
async function settleDone(
  runner: Runner,
  entry: UndoEntry,
  loop: Loop<RestarReport>,
  repoId: number,
): Promise<Loop<RestarReport>> {
  const { report } = loop;
  const settled = await settleRepo(runner.ctx, runner.clock, entry.id, repoId, true);
  if (!settled.success) {
    const stoppedBy = { messageKey: settled.error.messageKey };
    return {
      ...loop,
      report: { ...report, unrecorded: [...report.unrecorded, repoId], stoppedBy },
    };
  }
  return { ...loop, report: { ...report, restarred: [...report.restarred, repoId] } };
}

async function staleOne(
  runner: Runner,
  entry: UndoEntry,
  loop: Loop<RestarReport>,
  repoId: number,
): Promise<Loop<RestarReport>> {
  const settled = await settleRepo(runner.ctx, runner.clock, entry.id, repoId, false);
  const stoppedBy = settled.success ? null : { messageKey: settled.error.messageKey };
  const stale = [...loop.report.stale, repoId];
  return { ...loop, report: { ...loop.report, stale, stoppedBy } };
}

/** A repository of the entry to star again, with the records to write back after the PUT. */
interface RestarTarget {
  readonly item: RestarItem;
  readonly patches: readonly RecordPatch[];
}

async function restarOne(
  runner: Runner,
  entry: UndoEntry,
  loop: Loop<RestarReport>,
  { item, patches }: RestarTarget,
): Promise<Loop<RestarReport>> {
  if (!(await stillAsLeft(runner.ctx.db, patches))) {
    return staleOne(runner, entry, loop, item.repoId);
  }
  if (!(await paced(runner))) {
    return skipped(loop, item.repoId, runner.deps.signal);
  }
  const named = await currentItem(runner.ctx.db, item);
  const write = await writeStar(runner.client, 'star', named.fullName);
  return write.kind === 'applied'
    ? settleDone(runner, entry, wroteOne(loop), item.repoId)
    : failedWrite(loop, named, write, 'errors.bulk.restarFailed');
}

const EMPTY_RESTAR: RestarReport = {
  restarred: [],
  unrecorded: [],
  failed: [],
  stale: [],
  notAttempted: [],
  stoppedBy: null,
  cancelled: false,
};

/**
 * Stars an entry's repositories again. The progress starts at 0 with their number, since only
 * the entry knows it (the run dialog has no names to count before the run).
 */
async function restarAll(runner: Runner, entry: UndoEntry): Promise<RestarReport> {
  const { signal, onProgress } = runner.deps;
  const targets = (await entryItems(runner.ctx.db, entry.id)).flatMap(({ restar, patches }) =>
    restar === null ? [] : [{ item: restar, patches }],
  );
  onProgress?.(0, targets.length);
  let loop = startLoop(EMPTY_RESTAR);
  for (const [index, target] of targets.entries()) {
    loop = halted(loop.report, signal)
      ? skipped(loop, target.item.repoId, signal)
      : await restarOne(runner, entry, loop, target);
    onProgress?.(index + 1, targets.length);
  }
  return loop.report;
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
  if (!needsGitHub(entry)) {
    return err(NOT_UNSTAR);
  }
  const client = await readyClient(deps);
  if (!client.success) {
    return client;
  }
  const runner = runnerOf(db, deps, client.data);
  return exclusive(deps, () => restarAll(runner, entry));
}
