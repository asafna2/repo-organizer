// The note versions this device and the gist agreed on at the last sync (`gistNoteBases`,
// version 8; PRD 3.7, T8.05): a side that still holds its base did not change the note, so the
// other side's edit wins without a conflict copy (note-conflicts.ts). Saved after every
// successful sync; only changed rows are written.
import type { RepoOrganizerDb } from '@/shared/db/db';
import type { NoteBase, VersionStamp } from '@/shared/db/gist-types';
import type { Note } from '@/shared/db/types';

export async function loadNoteBases(
  db: RepoOrganizerDb,
): Promise<ReadonlyMap<number, VersionStamp>> {
  const rows = await db.gistNoteBases.toArray();
  return new Map(
    rows.map((row) => [row.repoId, { updatedAt: row.updatedAt, deviceId: row.deviceId }]),
  );
}

/** Makes the notes' versions the bases, in one transaction. */
export function saveNoteBases(db: RepoOrganizerDb, notes: readonly Note[]): Promise<void> {
  return db.transaction('rw', db.gistNoteBases, async () => {
    const stored = new Map((await db.gistNoteBases.toArray()).map((row) => [row.repoId, row]));
    const bases: readonly NoteBase[] = notes.map((note) => ({
      repoId: note.repoId,
      updatedAt: note.updatedAt,
      deviceId: note.deviceId,
    }));
    const changed = bases.filter((base) => {
      const old = stored.get(base.repoId);
      return old?.updatedAt !== base.updatedAt || old.deviceId !== base.deviceId;
    });
    const kept: ReadonlySet<number> = new Set(bases.map((base) => base.repoId));
    await db.gistNoteBases.bulkPut([...changed]);
    await db.gistNoteBases.bulkDelete([...stored.keys()].filter((id) => !kept.has(id)));
  });
}
