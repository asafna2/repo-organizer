// T8.05 (PRD 3.7): which note texts a merge would drop. Not built yet.
import type { VersionStamp } from '@/shared/db/gist-types';
import type { Note } from '@/shared/db/types';

export interface LostNote {
  readonly repoId: number;
  readonly body: string;
  readonly lost: VersionStamp;
  readonly won: VersionStamp;
}

export interface LostNoteInput {
  readonly local: readonly Note[];
  readonly remote: readonly Note[];
  readonly merged: readonly Note[];
  /** The note versions both sides had after the last sync. */
  readonly bases: ReadonlyMap<number, VersionStamp>;
}

export const findLostNotes: (input: LostNoteInput) => readonly LostNote[] = () => {
  throw new Error('Not built yet.');
};
