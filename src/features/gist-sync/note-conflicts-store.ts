// T8.05 (PRD 3.7, R7): the conflict copies of notes, in `noteConflicts` (version 8; device state,
// never exported or synced). The sync records a copy for every text a merge drops
// (note-conflicts.ts), in its own transaction and once per lost version, so a sync that runs again
// adds nothing. The screen lists them, newest first, and ends each one: keep the current note, or
// write the copy or a merged text as the note. That write is an ordinary note edit (stamped by
// this device, note-store.ts), so the next sync spreads it; the copy goes in the same transaction.
import { noteTooLong, writeNote } from '@/features/notes/note-store';
import type { RepoOrganizerDb } from '@/shared/db/db';
import type { NoteConflict } from '@/shared/db/gist-types';
import type { Note } from '@/shared/db/types';
import {
  guardedWrite,
  userStoreContext,
  type UserStoreDeps,
  type UserStoreError,
} from '@/shared/db/user-store';
import type { MessageKey } from '@/shared/i18n/en';
import { err, ok, type Result } from '@/shared/result';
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

const NOT_FOUND: ConflictError = {
  code: 'not-found',
  messageKey: 'errors.gist.conflictNotFound',
};

const sameStamp = (conflict: NoteConflict, lost: LostNote) =>
  conflict.lost.deviceId === lost.lost.deviceId &&
  Date.parse(conflict.lost.updatedAt) === Date.parse(lost.lost.updatedAt);

/** Security review L3: the most copies kept for one repository, and in all. */
export const MAX_CONFLICTS_PER_REPO = 5;
export const MAX_CONFLICTS = 1000;

/**
 * Re-review N11: a copy is never dropped to make room. A run whose new copies would pass a cap
 * stops before it writes (`errors.gist.conflictsFull`), so the losing text stays where it is,
 * until the user resolves copies.
 */
export class ConflictsFullStop extends Error {
  constructor() {
    super('The conflict copies are full.');
  }
}

async function freshCopies(
  db: RepoOrganizerDb,
  lost: readonly LostNote[],
): Promise<readonly LostNote[]> {
  const repoIds = [...new Set(lost.map((entry) => entry.repoId))];
  const existing = await db.noteConflicts.where('repoId').anyOf(repoIds).toArray();
  return lost.filter(
    (entry) => !existing.some((kept) => kept.repoId === entry.repoId && sameStamp(kept, entry)),
  );
}

/** Whether storing the copies of `lost` would pass a cap. */
export async function copiesOverflow(
  db: RepoOrganizerDb,
  lost: readonly LostNote[],
): Promise<boolean> {
  const fresh = await freshCopies(db, lost);
  if (fresh.length === 0) {
    return false;
  }
  if ((await db.noteConflicts.count()) + fresh.length > MAX_CONFLICTS) {
    return true;
  }
  for (const [repoId, group] of Map.groupBy(fresh, (entry) => entry.repoId)) {
    const kept = await db.noteConflicts.where('repoId').equals(repoId).count();
    if (kept + group.length > MAX_CONFLICTS_PER_REPO) {
      return true;
    }
  }
  return false;
}

/**
 * Stores a copy for each lost text this device does not keep yet; returns how many it added.
 * Run it in the sync's transaction (it must cover `noteConflicts`), after `copiesOverflow`.
 */
export async function recordLostNotes(
  db: RepoOrganizerDb,
  lost: readonly LostNote[],
  detectedAt: string,
  newId: () => string = () => crypto.randomUUID(),
): Promise<number> {
  const fresh = await freshCopies(db, lost);
  await db.noteConflicts.bulkPut(fresh.map((entry) => ({ id: newId(), ...entry, detectedAt })));
  return fresh.length;
}

function resolveWith(
  db: RepoOrganizerDb,
  deps: UserStoreDeps,
  id: string,
  body: (conflict: NoteConflict) => string | null,
): Promise<Result<Note | null, ConflictError>> {
  const ctx = userStoreContext(db, deps);
  return guardedWrite(ctx, 'noteConflicts.resolve', (meta) =>
    db.transaction('rw', [db.notes, db.noteConflicts], async () => {
      const conflict = await db.noteConflicts.get(id);
      if (conflict === undefined) {
        return err(NOT_FOUND);
      }
      const text = body(conflict);
      const note =
        text === null
          ? ((await db.notes.get(conflict.repoId)) ?? null)
          : await writeNote(db, meta, conflict.repoId, text);
      await db.noteConflicts.delete(id);
      return ok(note);
    }),
  );
}

export function createNoteConflictStore(
  db: RepoOrganizerDb,
  deps: UserStoreDeps = {},
): NoteConflictStore {
  return {
    list: () => db.noteConflicts.orderBy('detectedAt').reverse().toArray(),
    count: () => db.noteConflicts.count(),
    resolve: (id, choice) => {
      if (choice.kind === 'use-text') {
        const tooLong = noteTooLong(choice.body);
        if (tooLong !== null) {
          return Promise.resolve(err({ code: 'too-long', messageKey: tooLong.messageKey }));
        }
      }
      return resolveWith(db, deps, id, (conflict) =>
        choice.kind === 'keep-current'
          ? null
          : choice.kind === 'use-copy'
            ? conflict.body
            : choice.body,
      );
    },
  };
}
