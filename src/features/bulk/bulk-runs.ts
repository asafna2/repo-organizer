// The runs that go to GitHub (T6.13, T6.07): a bulk unstar, and the undo of an unstar entry, which
// stars the repositories again. Both run through the unstar runner with the stored token's client,
// `auth.profile.canWriteStars`, the page's stamp source, an abort signal and progress; the page
// hosts them once (BulkRunProvider). The undo of a local entry goes straight to the undo log. The
// outcome goes to the status.
import { afterFollowUpWrite } from '@/features/follow-ups/follow-up-actions';
import type { ReminderRefresh } from '@/features/follow-ups/follow-up-services';
import type { Translate } from '@/shared/i18n/translate';
import type { RepoOrganizerDb } from '@/shared/db/db';
import type { BulkPlan } from './bulk-types';
import { repoIdsOfPatches } from './patches';
import { createUndoLog, entryItems, type UndoLogDeps } from './undo-log';
import type { BulkOutcome } from './UndoStatus';

/** The repositories whose follow-ups an entry changed (review M3). */
async function followUpIdsOf(db: RepoOrganizerDb, entryId: string): Promise<readonly number[]> {
  try {
    const patches = (await entryItems(db, entryId)).flatMap((item) => item.patches);
    return repoIdsOfPatches(patches.filter((patch) => patch.table === 'followUps'));
  } catch {
    return [];
  }
}

/**
 * Undoes a local entry and says what came back (the status, the tag manager). An undo that
 * changed follow-ups refreshes the reminders, as a follow-up edit does (review M3).
 */
export async function undoLocal(
  db: RepoOrganizerDb,
  deps: UndoLogDeps,
  entryId: string,
  t: Translate,
  reminders?: ReminderRefresh,
): Promise<BulkOutcome> {
  const followUps = reminders === undefined ? [] : await followUpIdsOf(db, entryId);
  const result = await createUndoLog(db, deps).undo(entryId);
  if (!result.success) {
    return { kind: 'error', message: t(result.error.messageKey) };
  }
  if (reminders !== undefined && followUps.length > 0) {
    await afterFollowUpWrite(followUps, reminders);
  }
  return { kind: 'undone', restored: result.data.restored, stale: result.data.stale.length };
}

/** The names of the repositories an unstar plan changes, by id. */
export function namesOf(plan: BulkPlan): ReadonlyMap<number, string> {
  return new Map(
    plan.steps.flatMap((step) => step.changes.map((change) => [change.repoId, change.fullName])),
  );
}

/**
 * The names of the repositories an unstar entry would star again, by id (review M2); none when
 * the entry cannot be read (the report then counts without names).
 */
export async function restarNames(
  db: RepoOrganizerDb,
  entryId: string,
): Promise<ReadonlyMap<number, string>> {
  try {
    const items = await entryItems(db, entryId);
    return new Map(
      items.flatMap(({ restar }) => (restar === null ? [] : [[restar.repoId, restar.fullName]])),
    );
  } catch {
    return new Map();
  }
}
