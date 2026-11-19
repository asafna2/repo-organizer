// The sync data of this device (PRD 3.7, T8.03, R12): every user record of the export, tombstones
// included (user-data-snapshot.ts), and a reference for each repository they name. A private
// repository's name never leaves the device: its reference, and a saved repository of it, carry
// `fullName: null`. So does a repository this device has no `repos` row for, whose privacy it
// cannot know. Read inside a transaction over the user tables and `repos` for one consistent
// view. Nothing of the device's own state is read: not the undo log, note versions, the Lists
// snapshot, fork status, settings or the token (which lives in storage.local).
import { readUserData, referencedRepoIds } from '@/features/export-import/user-data-snapshot';
import type { RepoOrganizerDb } from '@/shared/db/db';
import type { Repo } from '@/shared/db/types';
import type { DeviceSeen, GistRepoRef, GistSavedRepo, SyncData } from './sync-data';
import { sortSyncData } from './sync-data';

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

export async function readLocalSyncData(
  db: RepoOrganizerDb,
  devices: Readonly<Record<string, DeviceSeen>>,
): Promise<SyncData> {
  const snapshot = await readUserData(db);
  const ids = referencedRepoIds(snapshot);
  const rows = await readRepoRows(db, ids);
  const repoRefs: readonly GistRepoRef[] = ids.map((id) => ({
    id,
    nodeId:
      rows.get(id)?.nodeId ?? snapshot.savedRepos.find((s) => s.repoId === id)?.nodeId ?? null,
    fullName: publicName(rows.get(id)),
  }));
  const savedRepos: readonly GistSavedRepo[] = snapshot.savedRepos.map((record) => ({
    ...record,
    fullName: publicName(rows.get(record.repoId)),
  }));
  return sortSyncData({ ...snapshot, savedRepos, repoRefs, devices });
}
