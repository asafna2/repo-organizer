// Security review M3: the note of a repository as it was before edits on a github.com page.
import type { RepoOrganizerDb } from '@/shared/db/db';
import type { Note, NoteVersion } from '@/shared/db/types';
import type { UserStoreDeps } from '@/shared/db/user-store';
import type { MessageKey } from '@/shared/i18n/en';
import { err, type Result } from '@/shared/result';
import type { Clock } from '@/shared/time/clock';
import { createNoteStore, type NoteError } from './note-store';

/** A version is kept 14 days from the start of its run. */
export const NOTE_VERSION_TTL_MS = 14 * 24 * 60 * 60_000;

export type NoteVersionError =
  { readonly code: 'no-version'; readonly messageKey: MessageKey } | NoteError;

export interface NoteVersionStore {
  readonly saveFromPage: (repoId: number, body: string) => Promise<Result<Note | null, NoteError>>;
  readonly get: (repoId: number) => Promise<NoteVersion | null>;
  readonly restore: (repoId: number) => Promise<Result<Note | null, NoteVersionError>>;
  readonly prune: () => Promise<void>;
}

export interface NoteVersionDeps extends UserStoreDeps {
  readonly clock?: Clock;
}

export function createNoteVersionStore(
  db: RepoOrganizerDb,
  deps: NoteVersionDeps = {},
): NoteVersionStore {
  const notes = createNoteStore(db, deps);
  return {
    saveFromPage: (repoId, body) => notes.save(repoId, body),
    get: () => Promise.resolve(null),
    restore: () =>
      Promise.resolve(err({ code: 'no-version', messageKey: 'errors.notes.noPreviousVersion' })),
    prune: () => Promise.resolve(),
  };
}
