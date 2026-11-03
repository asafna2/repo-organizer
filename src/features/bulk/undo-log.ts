// The undo log (D21, T6.05): the last 20 bulk actions, for at most 7 days, in IndexedDB so an undo
// survives a closed tab. `recordUndoEntry` runs inside the transaction of the action it records,
// so an action and its inverse are written together or not at all, and prunes the log there.
// `inspect` reports, before an undo, what later edits took over: it runs the undo in a
// transaction that it then aborts, so the report is exactly what the undo would do. `undo` writes
// the inverse (record-restore.ts), drops the entry, so it can never run twice, and turns gone any
// row an undo left without a source (unsourced-repos.ts, the rule of review H1). An unstar entry
// stars repositories again on GitHub first: its undo belongs to the unstar runner.
import { retireUnsourced } from '@/features/corpus/unsourced-repos';
import type { RepoOrganizerDb } from '@/shared/db/db';
import type { UndoEntry } from '@/shared/db/undo-types';
import {
  guardedWrite,
  userStoreContext,
  type UserStoreContext,
  type UserStoreDeps,
  type UserStoreError,
} from '@/shared/db/user-store';
import type { MessageKey } from '@/shared/i18n/en';
import { err, ok, type Result } from '@/shared/result';
import { stampedTransaction, type WriteMeta } from '@/shared/sync-meta/sync-meta';
import { systemClock, type Clock } from '@/shared/time/clock';
import { repoIdsOfPatches } from './patches';
import { runInverse, type StalePatch } from './record-restore';
import { undoEntrySchema } from './undo-schema';

export type { StalePatch, StaleReason } from './record-restore';

/** D21: 20 entries or 7 days, whichever ends first. */
export const UNDO_LIMITS = { maxEntries: 20, maxAgeMs: 7 * 24 * 60 * 60_000 } as const;

export interface UndoLogDeps extends UserStoreDeps {
  /** "Now" for the 7 days; the system clock by default. */
  readonly clock?: Clock;
}

export interface UndoOutcome {
  /** Records written back. */
  readonly restored: number;
  /** Records left alone: edited later, or their tag or folder is gone. */
  readonly stale: readonly StalePatch[];
}

export interface UndoReport extends UndoOutcome {
  readonly entry: UndoEntry;
  /** An unstar: the undo stars again on GitHub first (undoUnstar), one repository a second. */
  readonly needsGitHub: boolean;
  /** How many records (for an unstar, repositories) the undo would write back now. */
  readonly undoable: number;
}

export type UndoError =
  | { readonly code: 'gone'; readonly messageKey: MessageKey }
  | { readonly code: 'needs-github'; readonly messageKey: MessageKey }
  | UserStoreError;

export interface UndoLog {
  /** The entries that can still be undone, newest first. */
  readonly list: () => Promise<readonly UndoEntry[]>;
  /** What an undo would restore and what it would leave, read only; `gone` when it is gone. */
  readonly inspect: (id: string) => Promise<Result<UndoReport, UndoError>>;
  readonly undo: (id: string) => Promise<Result<UndoOutcome, UndoError>>;
}

export const UNDO_GONE: UndoError = { code: 'gone', messageKey: 'errors.bulk.undoGone' };
export const NEEDS_GITHUB: UndoError = {
  code: 'needs-github',
  messageKey: 'errors.bulk.needsGitHub',
};

export function isExpired(entry: UndoEntry, now: number): boolean {
  return Date.parse(entry.createdAt) < now - UNDO_LIMITS.maxAgeMs;
}

/** Drops the entries older than 7 days and all but the newest 20; inside a transaction. */
export async function pruneUndoLog(db: RepoOrganizerDb, now: number): Promise<void> {
  const cutoff = new Date(now - UNDO_LIMITS.maxAgeMs).toISOString();
  await db.undoLog.where('createdAt').below(cutoff).delete();
  const newestFirst = await db.undoLog.orderBy('createdAt').reverse().primaryKeys();
  const excess = newestFirst.slice(UNDO_LIMITS.maxEntries);
  if (excess.length > 0) {
    await db.undoLog.bulkDelete(excess);
  }
}

/**
 * Now, or 1 ms after the newest entry when the clock is not past it: entries keep their order in
 * the `createdAt` index, which the pruning walks, even when two actions share a millisecond.
 */
async function nextCreatedAt(db: RepoOrganizerDb, now: number): Promise<string> {
  const newest = await db.undoLog.orderBy('createdAt').last();
  const after = newest === undefined ? now : Math.max(now, Date.parse(newest.createdAt) + 1);
  return new Date(after).toISOString();
}

/**
 * Validates and writes an entry created now, then prunes; runs inside the transaction of the
 * action it records, which must cover `undoLog`. Returns the entry as written.
 */
export async function recordUndoEntry(
  db: RepoOrganizerDb,
  entry: Omit<UndoEntry, 'createdAt'>,
  now: number,
): Promise<UndoEntry> {
  const written = undoEntrySchema.parse({ ...entry, createdAt: await nextCreatedAt(db, now) });
  await db.undoLog.put(written);
  await pruneUndoLog(db, now);
  return written;
}

/** Rows that an undo left with no source and no live save turn gone, as everywhere else. */
export async function retireRowsOf(
  db: RepoOrganizerDb,
  entry: UndoEntry,
  now: number,
): Promise<void> {
  const ids = repoIdsOfPatches(
    entry.inverse.filter((patch) => patch.table === 'repos' || patch.table === 'savedRepos'),
  );
  if (ids.length === 0) {
    return;
  }
  const rows = (await db.repos.bulkGet([...ids])).flatMap((row) =>
    row === undefined ? [] : [row],
  );
  await retireUnsourced(db, rows, new Date(now).toISOString());
}

async function liveEntry(db: RepoOrganizerDb, id: string, now: number): Promise<UndoEntry | null> {
  const entry = await db.undoLog.get(id);
  return entry === undefined || isExpired(entry, now) ? null : entry;
}

function undoEntry(
  ctx: UserStoreContext,
  clock: Clock,
  id: string,
): Promise<Result<UndoOutcome, UndoError>> {
  const { db } = ctx;
  return guardedWrite(ctx, 'undo.apply', async (meta: WriteMeta) => {
    const entry = await liveEntry(db, id, clock.now());
    if (entry === null || entry.restar.length > 0) {
      return err(entry === null ? UNDO_GONE : NEEDS_GITHUB);
    }
    const outcome = await runInverse(db, meta, entry.inverse);
    await db.undoLog.delete(id);
    await retireRowsOf(db, entry, clock.now());
    return ok(outcome);
  });
}

/** Thrown to abort the dry run of `inspect`, carrying its report. */
class DryRun extends Error {
  constructor(readonly report: UndoReport | null) {
    super('Undo dry run.');
  }
}

async function inspectEntry(
  ctx: UserStoreContext,
  clock: Clock,
  id: string,
): Promise<UndoReport | null> {
  const { db } = ctx;
  try {
    await stampedTransaction(db, ctx.meta, db.tables, async (meta) => {
      const entry = await liveEntry(db, id, clock.now());
      const outcome = entry === null ? null : await runInverse(db, meta, entry.inverse);
      throw new DryRun(
        entry === null || outcome === null
          ? null
          : { entry, needsGitHub: false, undoable: outcome.restored, ...outcome },
      );
    });
  } catch (thrown) {
    if (thrown instanceof DryRun) {
      return thrown.report;
    }
    ctx.log.warn('An undo check failed.', { operation: 'undo.inspect' });
  }
  return null;
}

export function createUndoLog(db: RepoOrganizerDb, deps: UndoLogDeps = {}): UndoLog {
  const ctx = userStoreContext(db, deps);
  const clock = deps.clock ?? systemClock;
  return {
    list: async () => {
      const now = clock.now();
      const entries = await db.undoLog.orderBy('createdAt').reverse().toArray();
      return entries.filter((entry) => !isExpired(entry, now));
    },
    inspect: async (id) => {
      const report = await inspectEntry(ctx, clock, id);
      return report === null ? err(UNDO_GONE) : ok(report);
    },
    undo: (id) => undoEntry(ctx, clock, id),
  };
}
