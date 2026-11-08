// The free-text note of a repository (FR-04, T3.07): one `notes` record per repository, at most
// 20,000 characters. The body is stored as typed (the editor autosaves while the user types, so
// trimming would move the caret). An empty or blank body deletes the note: the record becomes a
// tombstone without its text, so Gist sync spreads the deletion and nothing private is kept.
import type { RepoOrganizerDb } from '@/shared/db/db';
import type { Note } from '@/shared/db/types';
import { USER_DATA_LIMITS, noteRecordSchema } from '@/shared/db/user-schema';
import {
  guardedWrite,
  userStoreContext,
  type UserStoreContext,
  type UserStoreDeps,
  type UserStoreError,
} from '@/shared/db/user-store';
import type { MessageKey } from '@/shared/i18n/en';
import { err, ok, type Result } from '@/shared/result';
import { isLive, liveMeta, tombstoneMeta, type WriteMeta } from '@/shared/sync-meta/sync-meta';

/** UTF-16 code units, as a textarea's `maxLength` counts them. */
export const NOTE_MAX_LENGTH = USER_DATA_LIMITS.noteBody;

export type NoteError =
  | { readonly code: 'too-long'; readonly max: number; readonly messageKey: MessageKey }
  | UserStoreError;

export interface NoteStore {
  /** The live note of a repository, or null. */
  readonly get: (repoId: number) => Promise<Note | null>;
  readonly listLive: () => Promise<readonly Note[]>;
  /** Every note, tombstones included (export, Gist sync). */
  readonly findAll: () => Promise<readonly Note[]>;
  /** Saves the body; a blank body deletes the note and gives null. */
  readonly save: (repoId: number, body: string) => Promise<Result<Note | null, NoteError>>;
}

async function getNote(db: RepoOrganizerDb, repoId: number): Promise<Note | null> {
  const note = await db.notes.get(repoId);
  return note !== undefined && isLive(note) ? note : null;
}

/** The error of a body over the limit, or null. */
export function noteTooLong(body: string): NoteError | null {
  return body.length > NOTE_MAX_LENGTH
    ? { code: 'too-long', max: NOTE_MAX_LENGTH, messageKey: 'errors.notes.tooLong' }
    : null;
}

/**
 * Writes `body` as the note of `repoId` inside the caller's read-write transaction, which must
 * include `notes`: a blank body leaves a tombstone, the same body changes nothing (and gives the
 * record back as it was). Gives the live note, or null.
 */
export async function writeNote(
  db: RepoOrganizerDb,
  meta: WriteMeta,
  repoId: number,
  body: string,
): Promise<Note | null> {
  const existing = await db.notes.get(repoId);
  const live = existing !== undefined && isLive(existing) ? existing : null;
  if (body.trim() === '') {
    if (live !== null) {
      const deleted = { ...live, body: '', ...tombstoneMeta(meta, live) };
      await db.notes.put(noteRecordSchema.parse(deleted));
    }
    return null;
  }
  if (live?.body === body) {
    return live;
  }
  const note = noteRecordSchema.parse({ repoId, body, ...liveMeta(meta, existing) });
  await db.notes.put(note);
  return note;
}

function saveNote(
  ctx: UserStoreContext,
  repoId: number,
  body: string,
): Promise<Result<Note | null, NoteError>> {
  const tooLong = noteTooLong(body);
  if (tooLong !== null) {
    return Promise.resolve(err(tooLong));
  }
  const { db } = ctx;
  return guardedWrite(ctx, 'notes.save', (meta) =>
    db.transaction('rw', db.notes, async () => ok(await writeNote(db, meta, repoId, body))),
  );
}

export function createNoteStore(db: RepoOrganizerDb, deps: UserStoreDeps = {}): NoteStore {
  const ctx = userStoreContext(db, deps);
  return {
    get: (repoId) => getNote(db, repoId),
    listLive: () => db.notes.filter(isLive).toArray(),
    findAll: () => db.notes.toArray(),
    save: (repoId, body) => saveNote(ctx, repoId, body),
  };
}
