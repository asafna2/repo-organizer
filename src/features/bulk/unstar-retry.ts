// Phase 6 UI review M2: records what a run changed on GitHub but could not record here (the
// local transaction after a successful write failed, so the run stopped there). From the report,
// the user records them afterwards, through the same local writes the run makes: for an unstar,
// the local change with its undo item (kept as saved in the extension when the run keeps them,
// D49), so the repository is under Undo and the next sync leaves a saved one in the library; for
// the undo of an unstar, the state written back and the repository taken out of the entry. The
// records stop at the first that fails again; the report then keeps the rest as unrecorded.
import type { RepoOrganizerDb } from '@/shared/db/db';
import { userStoreContext, type UserStoreContext } from '@/shared/db/user-store';
import type { MessageKey } from '@/shared/i18n/en';
import { ok } from '@/shared/result';
import { systemClock, type Clock } from '@/shared/time/clock';
import type { UndoLogDeps } from './undo-log';
import { recordUnstar, settleRepo } from './unstar-local';
import type { RestarReport, UnstarReport } from './unstar-runner';
import type { StarRunMode, StarRunResult } from './use-star-run';

export interface RecordContext {
  readonly mode: StarRunMode;
  /** The entry of an undo; an unstar's comes from its report. */
  readonly entryId: string | null;
  readonly keepSaved: boolean;
  readonly names: ReadonlyMap<number, string>;
}

export interface Recorded {
  readonly result: StarRunResult;
  /** Why a repository could not be recorded now; null when every one was. */
  readonly error: MessageKey | null;
}

interface Step<R> {
  readonly report: R;
  readonly error: MessageKey | null;
}

async function nameOf(ctx: UserStoreContext, context: RecordContext, id: number) {
  return context.names.get(id) ?? (await ctx.db.repos.get(id))?.fullName ?? '';
}

async function recordUnstars(
  ctx: UserStoreContext,
  clock: Clock,
  report: UnstarReport,
  context: RecordContext,
): Promise<Step<UnstarReport>> {
  let current = report;
  for (const repoId of report.unrecorded) {
    const item = { repoId, fullName: await nameOf(ctx, context, repoId) };
    const recorded = await recordUnstar(ctx, clock, current.entryId, item, context.keepSaved);
    if (!recorded.success) {
      return { report: current, error: recorded.error.messageKey };
    }
    const unrecorded = current.unrecorded.filter((id) => id !== repoId);
    current = recorded.data.recorded
      ? { ...current, entryId: recorded.data.entryId, unrecorded, done: [...current.done, repoId] }
      : { ...current, unrecorded, notStarred: [...current.notStarred, repoId] };
  }
  return { report: current, error: null };
}

async function recordRestars(
  ctx: UserStoreContext,
  clock: Clock,
  report: RestarReport,
  entryId: string,
): Promise<Step<RestarReport>> {
  let current = report;
  for (const repoId of report.unrecorded) {
    const settled = await settleRepo(ctx, clock, entryId, repoId, true);
    if (!settled.success) {
      return { report: current, error: settled.error.messageKey };
    }
    const unrecorded = current.unrecorded.filter((id) => id !== repoId);
    current = { ...current, unrecorded, restarred: [...current.restarred, repoId] };
  }
  return { report: current, error: null };
}

/** Records the unrecorded repositories of a run's report; see the file comment. */
export async function recordUnrecorded(
  db: RepoOrganizerDb,
  deps: UndoLogDeps,
  context: RecordContext,
  result: StarRunResult,
): Promise<Recorded> {
  if (!result.success) {
    return { result, error: null };
  }
  const ctx = userStoreContext(db, deps);
  const clock = deps.clock ?? systemClock;
  const report = result.data;
  if ('done' in report) {
    const step = await recordUnstars(ctx, clock, report, context);
    return { result: ok(step.report), error: step.error };
  }
  if (context.entryId === null) {
    return { result, error: null };
  }
  const step = await recordRestars(ctx, clock, report, context.entryId);
  return { result: ok(step.report), error: step.error };
}
