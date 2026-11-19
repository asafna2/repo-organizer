// T8.05 (PRD 3.7): the conflict copies of notes. Not built yet.
import type { RepoOrganizerDb } from '@/shared/db/db';
import type { NoteConflict } from '@/shared/db/gist-types';
import type { Note } from '@/shared/db/types';
import type { UserStoreDeps, UserStoreError } from '@/shared/db/user-store';
import type { MessageKey } from '@/shared/i18n/en';
import type { Result } from '@/shared/result';
import type { LostNote } from './note-conflicts';

export type ConflictChoice =
  | { readonly kind: 'keep-current' }
  | { readonly kind: 'use-copy' }
  | { readonly kind: 'use-text'; readonly body: string };

export type ConflictError =
  | { readonly code: 'not-found'; readonly messageKey: MessageKey }
  | { readonly code: 'too-long'; readonly messageKey: MessageKey }
  | UserStoreError;

export interface NoteConflictStore {
  /** Every conflict copy, newest first. */
  readonly list: () => Promise<readonly NoteConflict[]>;
  readonly count: () => Promise<number>;
  /** Ends a conflict: keeps the current note, or writes the copy or a merged text as the note. */
  readonly resolve: (
    id: string,
    choice: ConflictChoice,
  ) => Promise<Result<Note | null, ConflictError>>;
}

export const recordLostNotes: (
  db: RepoOrganizerDb,
  lost: readonly LostNote[],
  detectedAt: string,
  newId?: () => string,
) => Promise<number> = () => Promise.reject(new Error('Not built yet.'));

export const createNoteConflictStore: (
  db: RepoOrganizerDb,
  deps?: UserStoreDeps,
) => NoteConflictStore = () => {
  throw new Error('Not built yet.');
};
