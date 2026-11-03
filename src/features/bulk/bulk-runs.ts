// The runs that go to GitHub (T6.13, T6.07): a bulk unstar, and the undo of an unstar entry, which
// stars the repositories again. Both run through the unstar runner with the stored token's client,
// `auth.profile.canWriteStars`, the page's stamp source, an abort signal and progress; the undo of
// a local entry goes straight to the undo log. The outcome goes to the status.
import { useT } from '@/shared/i18n/use-t';
import type { Translate } from '@/shared/i18n/translate';
import type { RepoOrganizerDb } from '@/shared/db/db';
import type { UndoLabel } from '@/shared/db/undo-types';
import { useBulkServices } from './bulk-services';
import type { BulkPlan } from './bulk-types';
import { useStarRun, type StarRunMode, type StarRunResult } from './StarRunDialog';
import { createUndoLog, type UndoLogDeps } from './undo-log';
import type { BulkOutcome } from './UndoStatus';
import { runUnstar, undoUnstar } from './unstar-runner';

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

export function useBulkRuns(onOutcome: (outcome: BulkOutcome) => void) {
  const { t } = useT();
  const { db, deps, context, client, wait } = useBulkServices();
  const runner = useStarRun();
  const starDeps = (signal: AbortSignal, onProgress: (done: number, total: number) => void) => ({
    ...deps,
    client,
    canWriteStars: context.canWriteStars,
    wait,
    signal,
    onProgress,
  });
  const unstar = (plan: BulkPlan): void => {
    runner.start('unstar', namesOf(plan), (signal, onProgress) =>
      runUnstar(db, plan, starDeps(signal, onProgress)),
    );
  };
  const undo = (entryId: string, label: UndoLabel): void => {
    if (label.action === 'unstar') {
      runner.start('restar', new Map(), (signal, onProgress) =>
        undoUnstar(db, entryId, starDeps(signal, onProgress)),
      );
      return;
    }
    void undoLocal(db, deps, entryId, t).then(onOutcome);
  };
  const finish = (_mode: StarRunMode, result: StarRunResult): void => {
    runner.reset();
    onOutcome(outcomeOfRun(result, t));
  };
  return { runner, unstar, undo, finish };
}
