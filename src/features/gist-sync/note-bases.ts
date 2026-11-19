// The note versions this device and the gist agreed on at the last sync (`gistNoteBases`,
// version 8; PRD 3.7, T8.05): a side that still holds its base did not change the note, so the
// other side's edit wins without a conflict copy (note-conflicts.ts). Saved after a successful
// push, and only for the notes this device now holds as they were pushed (code review H1): a note
// the user edited during the sync keeps its old base, so the next sync still sees both edits and
// keeps the losing text. Only changed rows are written.
import type { RepoOrganizerDb } from '@/shared/db/db';
import type { NoteBase, VersionStamp } from '@/shared/db/gist-types';
import type { Note } from '@/shared/db/types';
import { sameRecord } from './lww';

export async function loadNoteBases(
  db: RepoOrganizerDb,
): Promise<ReadonlyMap<number, VersionStamp>> {
  const rows = await db.gistNoteBases.toArray();
  return new Map(
    rows.map((row) => [row.repoId, { updatedAt: row.updatedAt, deviceId: row.deviceId }]),
  );
}

/** Makes the pushed notes' versions the bases where this device holds them as pushed. */
export function saveNoteBases(db: RepoOrganizerDb, pushed: readonly Note[]): Promise<void> {
  return db.transaction('rw', db.gistNoteBases, db.notes, async () => {
    const stored = new Map((await db.gistNoteBases.toArray()).map((row) => [row.repoId, row]));
    const local = new Map((await db.notes.toArray()).map((note) => [note.repoId, note]));
    const agreed = pushed.filter((note) => {
      const here = local.get(note.repoId);
      return here !== undefined && sameRecord(here, note);
    });
    const bases: readonly NoteBase[] = agreed.map((note) => ({
      repoId: note.repoId,
      updatedAt: note.updatedAt,
      deviceId: note.deviceId,
    }));
    const changed = bases.filter((base) => {
      const old = stored.get(base.repoId);
      return old?.updatedAt !== base.updatedAt || old.deviceId !== base.deviceId;
    });
    const pushedIds: ReadonlySet<number> = new Set(pushed.map((note) => note.repoId));
    await db.gistNoteBases.bulkPut([...changed]);
    await db.gistNoteBases.bulkDelete([...stored.keys()].filter((id) => !pushedIds.has(id)));
  });
}

/** Forgets every base: a new gist starts without agreement (code review L6). */
export async function clearNoteBases(db: RepoOrganizerDb): Promise<void> {
  await db.gistNoteBases.clear();
}
