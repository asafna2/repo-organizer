// The note versions this device and the gist agreed on (`gistNoteBases`, version 8; PRD 3.7,
// T8.05): a side that still holds its base did not change the note, so the other side's edit wins
// without a conflict copy (note-conflicts.ts).
//
// Second fix round (re-review N4, N6): a base only advances at a pull, never after a push or a
// read-back, and only to the pulled note when it is what this device holds after the merge (it
// had it, or the merge takes it). One more condition makes a
// lost update of the whole gist harmless: when the pulled gist was written by this device, a note
// this device wrote proves nothing (another device may never have seen it, and may overwrite the
// gist with its older merge), so such a note keeps its old base. Once another device's write
// carries it, that device merged with it, and the base advances. A text is therefore only "agreed"
// when another device has shown it back.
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

export interface PulledNotes {
  /** The notes after the merge: what this device holds once the run writes. */
  readonly merged: readonly Note[];
  /** The gist's notes. */
  readonly pulled: readonly Note[];
  /** Who wrote the pulled gist (its meta file). */
  readonly writtenBy: string;
  readonly deviceId: string;
}

/**
 * The notes whose base may advance at this pull: the gist's version won the merge (this device
 * held it already or takes it now), and another device has shown it (see the file comment).
 */
export function agreedNotes(input: PulledNotes): readonly Note[] {
  const merged = new Map(input.merged.map((note) => [note.repoId, note]));
  return input.pulled.filter((note) => {
    const kept = merged.get(note.repoId);
    const shownBack = input.writtenBy !== input.deviceId || note.deviceId !== input.deviceId;
    return kept !== undefined && sameRecord(kept, note) && shownBack;
  });
}

/** Advances the bases of the agreed notes; other bases stay as they are. */
export function advanceNoteBases(db: RepoOrganizerDb, input: PulledNotes): Promise<void> {
  const bases: readonly NoteBase[] = agreedNotes(input).map((note) => ({
    repoId: note.repoId,
    updatedAt: note.updatedAt,
    deviceId: note.deviceId,
  }));
  return db.transaction('rw', db.gistNoteBases, async () => {
    await db.gistNoteBases.bulkPut([...bases]);
  });
}

/** Forgets every base: a new gist starts without agreement (code review L6). */
export async function clearNoteBases(db: RepoOrganizerDb): Promise<void> {
  await db.gistNoteBases.clear();
}
