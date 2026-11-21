// The sync data of this device (PRD 3.7, T8.03, R12): every user record of the export, tombstones
// included (user-data-snapshot.ts), and a reference for each repository they name. A private
// repository's name never leaves the device: its reference, and a saved repository of it, carry
// `fullName: null`. So does a repository this device has no `repos` row for, whose privacy it
// cannot know. Read in one read transaction over the user tables and `repos`, so the view is
// consistent (a tag and its tagging made in between are both in it, or both out); the raw records
// come back too, so the write can tell which ones changed since (local-plan.ts). Nothing of the
// device's own state is read: not the undo log, note versions, the Lists snapshot, fork status,
// settings or the token (which lives in storage.local).
import {
  readUserData,
  referencedRepoIds,
  userDataTables,
  type UserDataSnapshot,
} from '@/features/export-import/user-data-snapshot';
import type { RepoOrganizerDb } from '@/shared/db/db';
import type { NoteBase, NoteConflict } from '@/shared/db/gist-types';
import type { Repo } from '@/shared/db/types';
import { metaEntrySchema } from '@/shared/db/schema';
import { clampAll } from './gist-clamp';
import { neutralTombstone } from './gist-privacy';
import { loadNoteRows } from './note-rows';
import type { DeviceSeen, GistRepoRef, GistSavedRepo, SyncData } from './sync-data';
import { SYNC_COLLECTIONS, sortSyncData } from './sync-data';

export interface LocalSnapshot {
  /** The sync data, private names left out. */
  readonly data: SyncData;
  /** The records as stored, for the check of what changed since the read. */
  readonly raw: UserDataSnapshot;
  /** The note rows (note-rows.ts) in the same read. */
  readonly rows: ReadonlyMap<number, NoteBase>;
  /** The conflict copies this device keeps, for the caps (re-review 2 M-2). */
  readonly copies: readonly NoteConflict[];
  /** `meta.lastStamp` in the same read. */
  readonly lastStamp: string | null;
}

/** A name only for a repository this device knows to be public. */
export function publicName(row: Repo | undefined): string | null {
  return row === undefined || row.isPrivate ? null : row.fullName;
}

/** The rows of `repos` for `ids`, by id. */
export async function readRepoRows(
  db: RepoOrganizerDb,
  ids: readonly number[],
): Promise<ReadonlyMap<number, Repo>> {
  const rows = await db.repos.bulkGet([...ids]);
  return new Map(rows.flatMap((row) => (row === undefined ? [] : [[row.id, row] as const])));
}

function toSyncData(
  raw: UserDataSnapshot,
  rows: ReadonlyMap<number, Repo>,
  devices: Readonly<Record<string, DeviceSeen>>,
): SyncData {
  const saved = new Map(raw.savedRepos.map((record) => [record.repoId, record]));
  const repoRefs: readonly GistRepoRef[] = referencedRepoIds(raw).map((id) => ({
    id,
    nodeId: rows.get(id)?.nodeId ?? saved.get(id)?.nodeId ?? null,
    fullName: publicName(rows.get(id)),
  }));
  const savedRepos: readonly GistSavedRepo[] = raw.savedRepos.map((record) => ({
    ...record,
    fullName: publicName(rows.get(record.repoId)),
  }));
  // R3-10: a link tombstone carries no address in the sync, here as in the gist.
  const links = raw.links.map((link) => (link.deletedAt === null ? link : neutralTombstone(link)));
  return sortSyncData({ ...raw, links, savedRepos, repoRefs, devices });
}

/** Every record with a stamp far in the future clamped to `now` (gist-clamp.ts). */
function clamped(data: SyncData, now: number): SyncData {
  const records = Object.fromEntries(
    SYNC_COLLECTIONS.map((collection) => [
      collection,
      clampAll(data[collection] as readonly object[], now).records,
    ]),
  );
  return { ...data, ...records };
}

export function readLocalSnapshot(
  db: RepoOrganizerDb,
  devices: Readonly<Record<string, DeviceSeen>>,
  now?: number,
): Promise<LocalSnapshot> {
  const tables = [...userDataTables(db), db.repos, db.meta, db.gistNoteBases, db.noteConflicts];
  return db.transaction('r', tables, async () => {
    const raw = await readUserData(db);
    const rows = await readRepoRows(db, referencedRepoIds(raw));
    const data = toSyncData(raw, rows, devices);
    // Code review M3: the stamp mark as of this read; an edit after it is sent by the next run.
    const stored = metaEntrySchema.safeParse(await db.meta.get('lastStamp'));
    const lastStamp = stored.success && stored.data.key === 'lastStamp' ? stored.data.value : null;
    // R3-1: the note vectors in the same read, so this device's edits count before the merge.
    const noteRows = await loadNoteRows(db);
    const copies = await db.noteConflicts.toArray();
    return {
      data: now === undefined ? data : clamped(data, now),
      raw,
      lastStamp,
      rows: noteRows,
      copies,
    };
  });
}

export async function readLocalSyncData(
  db: RepoOrganizerDb,
  devices: Readonly<Record<string, DeviceSeen>>,
): Promise<SyncData> {
  return (await readLocalSnapshot(db, devices)).data;
}
