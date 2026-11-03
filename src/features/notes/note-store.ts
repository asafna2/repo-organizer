import type { RepoOrganizerDb } from '@/shared/db/db';
import type { Note } from '@/shared/db/types';
import type { UserStoreDeps, UserStoreError } from '@/shared/db/user-store';
import type { MessageKey } from '@/shared/i18n/en';
import type { Result } from '@/shared/result';

export const NOTE_MAX_LENGTH = 20_000;

export type NoteError =
  | { readonly code: 'too-long'; readonly max: number; readonly messageKey: MessageKey }
  | UserStoreError;

export interface NoteStore {
  readonly get: (repoId: number) => Promise<Note | null>;
  readonly listLive: () => Promise<readonly Note[]>;
  readonly findAll: () => Promise<readonly Note[]>;
  readonly save: (repoId: number, body: string) => Promise<Result<Note | null, NoteError>>;
}

export function createNoteStore(db: RepoOrganizerDb, deps: UserStoreDeps = {}): NoteStore {
  throw new Error(`not implemented: ${typeof db} ${typeof deps}`);
}
