// T8.05 (PRD 3.7, R7): which note texts a merge drops. When this device and the gist hold two
// different versions of a note, last write wins (merge.ts); the losing text is kept as a conflict
// copy unless its side did not change the note since the last sync, that is unless the losing
// version is the base both sides agreed on then (gistNoteBases). With no base (a device's first
// sync) two different texts are a conflict. A loser without text (a tombstone, or a blank note)
// or with the winner's text loses nothing. Neither does a loser whose own device wrote the winner
// after it (second fix round): stamps are monotonic per device, so that device replaced its own
// text, and any other device's edit would carry the other device's id. Pure: the sync records the
// copies (note-conflicts-store.ts).
import type { VersionStamp } from '@/shared/db/gist-types';
import type { Note } from '@/shared/db/types';
import { sameRecord } from './lww';

export interface LostNote {
  readonly repoId: number;
  /** The text that lost. */
  readonly body: string;
  readonly lost: VersionStamp;
  readonly won: VersionStamp;
}

export interface LostNoteInput {
  readonly local: readonly Note[];
  readonly remote: readonly Note[];
  /** The notes after the merge. */
  readonly merged: readonly Note[];
  /** The note versions both sides had after the last sync. */
  readonly bases: ReadonlyMap<number, VersionStamp>;
}

const stampOf = (note: Note): VersionStamp => ({
  updatedAt: note.updatedAt,
  deviceId: note.deviceId,
});

function isBase(note: Note, base: VersionStamp | undefined): boolean {
  return (
    base !== undefined &&
    base.deviceId === note.deviceId &&
    Date.parse(base.updatedAt) === Date.parse(note.updatedAt)
  );
}

function lostOf(
  local: Note,
  remote: Note,
  winner: Note,
  base: VersionStamp | undefined,
): LostNote | null {
  if (sameRecord(local, remote)) {
    return null;
  }
  const loser = sameRecord(winner, local) ? remote : local;
  const losesText =
    loser.deletedAt === null &&
    loser.body.trim() !== '' &&
    loser.body !== winner.body &&
    loser.deviceId !== winner.deviceId;
  return losesText && !isBase(loser, base)
    ? { repoId: loser.repoId, body: loser.body, lost: stampOf(loser), won: stampOf(winner) }
    : null;
}

/** The texts the merge drops that the user did not drop, by repository. */
export function findLostNotes(input: LostNoteInput): readonly LostNote[] {
  const remote = new Map(input.remote.map((note) => [note.repoId, note]));
  const merged = new Map(input.merged.map((note) => [note.repoId, note]));
  return input.local.flatMap((local) => {
    const other = remote.get(local.repoId);
    const winner = merged.get(local.repoId);
    if (other === undefined || winner === undefined) {
      return [];
    }
    const found = lostOf(local, other, winner, input.bases.get(local.repoId));
    return found === null ? [] : [found];
  });
}
