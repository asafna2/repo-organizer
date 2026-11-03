// The runs that go to GitHub (T6.13, T6.07): a bulk unstar, and the undo of an unstar entry, which
// stars the repositories again. Both run through the unstar runner with the stored token's client,
// `auth.profile.canWriteStars`, the page's stamp source, an abort signal and progress; the page
// hosts them once (BulkRunProvider). The undo of a local entry goes straight to the undo log. The
// outcome goes to the status.
import type { Translate } from '@/shared/i18n/translate';
import type { RepoOrganizerDb } from '@/shared/db/db';
import type { BulkPlan } from './bulk-types';
import { createUndoLog, entryItems, type UndoLogDeps } from './undo-log';
import type { BulkOutcome } from './UndoStatus';
import type { StarRunResult } from './use-star-run';

/** What the status says after a run on GitHub. */
export function outcomeOfRun(result: StarRunResult, t: Translate): BulkOutcome {
  if (!result.success) {
    return { kind: 'error', message: t(result.error.messageKey) };
  }
  const report = result.data;
  if (!('done' in report)) {
    return { kind: 'undone', restored: report.restarred.length, stale: report.stale.length };
  }
  return report.entryId === null
    ? { kind: 'nothing' }
    : {
        kind: 'applied',
        entryId: report.entryId,
        label: { action: 'unstar', count: report.done.length, name: null, target: null },
      };
}

/** Undoes a local entry and says what came back (the status, the tag manager). */
export async function undoLocal(
  db: RepoOrganizerDb,
  deps: UndoLogDeps,
  entryId: string,
  t: Translate,
): Promise<BulkOutcome> {
  const result = await createUndoLog(db, deps).undo(entryId);
  return result.success
    ? { kind: 'undone', restored: result.data.restored, stale: result.data.stale.length }
    : { kind: 'error', message: t(result.error.messageKey) };
}

/** The names of the repositories an unstar plan changes, by id. */
export function namesOf(plan: BulkPlan): ReadonlyMap<number, string> {
  return new Map(
    plan.steps.flatMap((step) => step.changes.map((change) => [change.repoId, change.fullName])),
  );
}

/** The names of the repositories an unstar entry would star again, by id (review M2). */
export async function restarNames(
  db: RepoOrganizerDb,
  entryId: string,
): Promise<ReadonlyMap<number, string>> {
  const items = await entryItems(db, entryId);
  return new Map(
    items.flatMap(({ restar }) => (restar === null ? [] : [[restar.repoId, restar.fullName]])),
  );
}
