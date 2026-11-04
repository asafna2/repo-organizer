// The undo log (D21, T6.05): the last 20 bulk actions, for at most 7 days, in IndexedDB so an undo
// survives a closed tab. `recordUndoEntry` runs inside the transaction of the action it records,
// so an action and its inverse are written together or not at all, and prunes the log there. An
// entry is a small header in `undoLog` and its records are rows of `undoItems` (review M4): the
// list reads headers only, and an unstar run appends one row a repository. `inspect` reports,
// before an undo, what later edits took over: it makes the undo's own decision in a read-only
// transaction (review L1: no stamp is taken), so the report is what the undo would do. `undo`
// writes the inverse (record-restore.ts), drops the entry, so it can never run twice, and turns
// gone any row an undo left without a source (unsourced-repos.ts, the rule of review H1). An
// unstar entry stars repositories again on GitHub first: its undo belongs to the unstar runner.
import { retireUnsourced } from '@/features/corpus/unsourced-repos';
import type { RepoOrganizerDb } from '@/shared/db/db';
import type {
  RecordPatch,
  RestarItem,
  UndoEntry,
  UndoItem,
  UndoLabel,
} from '@/shared/db/undo-types';
import {
  guardedWrite,
  userStoreContext,
  type UserStoreContext,
  type UserStoreDeps,
  type UserStoreError,
} from '@/shared/db/user-store';
import type { MessageKey } from '@/shared/i18n/en';
import { err, ok, type Result } from '@/shared/result';
import type { WriteMeta } from '@/shared/sync-meta/sync-meta';
import { systemClock, type Clock } from '@/shared/time/clock';
import { repoIdOfPatch, repoIdsOfPatches } from './patches';
import { inspectGroups, inspectInverse, runInverse, type StalePatch } from './record-restore';
import { undoEntrySchema, undoItemSchema } from './undo-schema';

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
  /** Records left alone: edited later, or their tag or folder is gone (or still used). */
  readonly stale: readonly StalePatch[];
}

export interface UndoReport extends UndoOutcome {
  readonly entry: UndoEntry;
  /** An unstar: the undo stars again on GitHub first (undoUnstar), in the shared write bucket. */
  readonly needsGitHub: boolean;
  /** How many records (for an unstar, repositories) the undo would write back now. */
  readonly undoable: number;
}

export type UndoError =
  | { readonly code: 'gone'; readonly messageKey: MessageKey }
  | { readonly code: 'needs-github'; readonly messageKey: MessageKey }
  | UserStoreError;

export interface UndoLog {
  /** The entries that can still be undone, newest first: headers only. */
  readonly list: () => Promise<readonly UndoEntry[]>;
  /** What an undo would restore and what it would leave, read only; `gone` when it is gone. */
  readonly inspect: (id: string) => Promise<Result<UndoReport, UndoError>>;
  readonly undo: (id: string) => Promise<Result<UndoOutcome, UndoError>>;
}

/** An item before it joins an entry: its records, and for an unstar the star to give back. */
export interface NewUndoItem {
  readonly repoId: number | null;
  readonly patches: readonly RecordPatch[];
  readonly restar: RestarItem | null;
}

export const UNDO_GONE: UndoError = { code: 'gone', messageKey: 'errors.bulk.undoGone' };
export const NEEDS_GITHUB: UndoError = {
  code: 'needs-github',
  messageKey: 'errors.bulk.needsGitHub',
};
const UNDO_STORAGE: UndoError = { code: 'storage', messageKey: 'errors.userData.storage' };

export function isExpired(entry: UndoEntry, now: number): boolean {
  return Date.parse(entry.createdAt) < now - UNDO_LIMITS.maxAgeMs;
}

/** An unstar entry: its undo stars again on GitHub, through the unstar runner. */
export function needsGitHub(entry: UndoEntry): boolean {
  return entry.label.action === 'unstar';
}

/** One item a patch: the items of a local action, in the order it wrote them. */
export function patchItems(patches: readonly RecordPatch[]): readonly NewUndoItem[] {
  return patches.map((patch) => ({ repoId: repoIdOfPatch(patch), patches: [patch], restar: null }));
}

/** The items of an entry, in order. */
export function entryItems(db: RepoOrganizerDb, entryId: string): Promise<readonly UndoItem[]> {
  return db.undoItems.where('entryId').equals(entryId).toArray();
}

/** Drops the entries older than 7 days and all but the newest 20, with their items. */
export async function pruneUndoLog(db: RepoOrganizerDb, now: number): Promise<void> {
  const cutoff = new Date(now - UNDO_LIMITS.maxAgeMs).toISOString();
  const expired = await db.undoLog.where('createdAt').below(cutoff).primaryKeys();
  const newestFirst = await db.undoLog.orderBy('createdAt').reverse().primaryKeys();
  const pruned = [...new Set([...expired, ...newestFirst.slice(UNDO_LIMITS.maxEntries)])];
  if (pruned.length > 0) {
    await db.undoLog.bulkDelete(pruned);
    await db.undoItems.where('entryId').anyOf(pruned).delete();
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
 * Validates and writes an entry created now with its items, then prunes; runs inside the
 * transaction of the action it records, which must cover `undoLog` and `undoItems`.
 */
export async function recordUndoEntry(
  db: RepoOrganizerDb,
  entry: { readonly id: string; readonly label: UndoLabel },
  items: readonly NewUndoItem[],
  now: number,
): Promise<UndoEntry> {
  const written = undoEntrySchema.parse({ ...entry, createdAt: await nextCreatedAt(db, now) });
  await db.undoLog.put(written);
  await db.undoItems.bulkPut(
    items.map((item, seq) => undoItemSchema.parse({ ...item, entryId: written.id, seq })),
  );
  await pruneUndoLog(db, now);
  return written;
}

/** Rows that an undo left with no source and no live save turn gone, as everywhere else. */
export async function retireRowsOf(
  db: RepoOrganizerDb,
  patches: readonly RecordPatch[],
  now: number,
): Promise<void> {
  const ids = repoIdsOfPatches(
    patches.filter((patch) => patch.table === 'repos' || patch.table === 'savedRepos'),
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
    if (entry === null || needsGitHub(entry)) {
      return err(entry === null ? UNDO_GONE : NEEDS_GITHUB);
    }
    const patches = (await entryItems(db, id)).flatMap((item) => item.patches);
    const outcome = await runInverse(db, meta, patches);
    await db.undoLog.delete(id);
    await db.undoItems.where('entryId').equals(id).delete();
    await retireRowsOf(db, patches, clock.now());
    return ok(outcome);
  });
}

/** An unstar: a repository is undoable when every record of it is as the unstar left it. */
async function reportOf(
  db: RepoOrganizerDb,
  entry: UndoEntry,
  items: readonly UndoItem[],
): Promise<UndoReport> {
  if (!needsGitHub(entry)) {
    const outcome = await inspectInverse(
      db,
      items.flatMap((item) => item.patches),
    );
    return { entry, needsGitHub: false, undoable: outcome.restored, ...outcome };
  }
  const outcomes = await inspectGroups(
    db,
    items.map((item) => item.patches),
  );
  const undoable = outcomes.filter((outcome) => outcome.stale.length === 0).length;
  const stale = outcomes.flatMap((outcome) => outcome.stale);
  return { entry, needsGitHub: true, undoable, restored: undoable, stale };
}

async function inspectEntry(
  ctx: UserStoreContext,
  clock: Clock,
  id: string,
): Promise<Result<UndoReport, UndoError>> {
  const { db } = ctx;
  try {
    return await db.transaction('r', db.tables, async () => {
      const entry = await liveEntry(db, id, clock.now());
      return entry === null
        ? err(UNDO_GONE)
        : ok(await reportOf(db, entry, await entryItems(db, id)));
    });
  } catch {
    ctx.log.warn('An undo check failed.', { operation: 'undo.inspect' });
    return err(UNDO_STORAGE);
  }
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
    inspect: (id) => inspectEntry(ctx, clock, id),
    undo: (id) => undoEntry(ctx, clock, id),
  };
}
