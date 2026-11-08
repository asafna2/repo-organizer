// Security review M3: a compromised github.com renderer can overwrite any note through the panel
// messages, with any repository page as its URL. So every note edit made on a github.com page
// (`annotations/update`) goes through `saveFromPage`, which keeps, per repository, the body from
// before the run of such edits in the `noteVersions` table of IndexedDB (never storage.local,
// which content scripts may reach). Later edits of the same run leave that body alone, so an
// attacker cannot push the original out by writing twice; the run ends when the note changes
// anywhere else (the dashboard, an import, a sync), since the stamp the run left is gone then.
// The note write and the version share one transaction. A version is kept 14 days from the start
// of its run; it is device state, never exported or synced. The dashboard reads it and restores
// it (`restore`), and the body it replaces becomes the version, so a restore can be undone.
import { z } from 'zod';
import type { RepoOrganizerDb } from '@/shared/db/db';
import type { Note, NoteVersion } from '@/shared/db/types';
import { USER_DATA_LIMITS, isoDateTimeSchema, repoIdSchema } from '@/shared/db/user-schema';
import { guardedWrite, userStoreContext, type UserStoreDeps } from '@/shared/db/user-store';
import type { MessageKey } from '@/shared/i18n/en';
import { err, ok, type Result } from '@/shared/result';
import { isLive } from '@/shared/sync-meta/sync-meta';
import { systemClock, type Clock } from '@/shared/time/clock';
import { noteTooLong, writeNote, type NoteError } from './note-store';

/** A version is kept 14 days from the start of its run. */
export const NOTE_VERSION_TTL_MS = 14 * 24 * 60 * 60_000;

interface NoVersion {
  readonly code: 'no-version';
  readonly messageKey: MessageKey;
}

export type NoteVersionError = NoVersion | NoteError;

export interface NoteVersionStore {
  /** Saves a note edited on a github.com page, keeping the body from before the run. */
  readonly saveFromPage: (repoId: number, body: string) => Promise<Result<Note | null, NoteError>>;
  /** The version of a repository's note, or null when none is kept (or it is too old). */
  readonly get: (repoId: number) => Promise<NoteVersion | null>;
  /** Brings the version back as the note; the body it replaces becomes the version. */
  readonly restore: (repoId: number) => Promise<Result<Note | null, NoteVersionError>>;
  /** Deletes every version older than 14 days. */
  readonly prune: () => Promise<void>;
}

export interface NoteVersionDeps extends UserStoreDeps {
  readonly clock?: Clock;
}

const NO_VERSION: NoVersion = { code: 'no-version', messageKey: 'errors.notes.noPreviousVersion' };

const noteVersionSchema: z.ZodType<NoteVersion> = z
  .object({
    repoId: repoIdSchema,
    body: z.string().min(1).max(USER_DATA_LIMITS.noteBody),
    savedAt: isoDateTimeSchema,
    noteUpdatedAt: isoDateTimeSchema,
  })
  .readonly();

function iso(ms: number): string {
  return new Date(ms).toISOString();
}

function isFresh(version: NoteVersion, now: number): boolean {
  return now - Date.parse(version.savedAt) <= NOTE_VERSION_TTL_MS;
}

function liveNote(note: Note | undefined): Note | null {
  return note !== undefined && isLive(note) ? note : null;
}

async function pruneOld(db: RepoOrganizerDb, now: number): Promise<void> {
  await db.noteVersions
    .where('savedAt')
    .below(iso(now - NOTE_VERSION_TTL_MS))
    .delete();
}

/** Keeps `before` as the version, unless it continues a run that already kept an earlier body. */
async function keepPrevious(
  db: RepoOrganizerDb,
  now: number,
  before: Note,
  after: Note,
): Promise<void> {
  const kept = await db.noteVersions.get(before.repoId);
  const sameRun =
    kept !== undefined && isFresh(kept, now) && kept.noteUpdatedAt === before.updatedAt;
  const next: NoteVersion = sameRun
    ? { ...kept, noteUpdatedAt: after.updatedAt }
    : {
        repoId: before.repoId,
        body: before.body,
        savedAt: iso(now),
        noteUpdatedAt: after.updatedAt,
      };
  await db.noteVersions.put(noteVersionSchema.parse(next));
}

/** Writes the version back as the note inside the caller's transaction; see `restore`. */
async function restoreIn(
  db: RepoOrganizerDb,
  meta: Parameters<typeof writeNote>[1],
  repoId: number,
  now: number,
): Promise<Result<Note | null, NoVersion>> {
  const kept = await db.noteVersions.get(repoId);
  if (kept === undefined || !isFresh(kept, now)) {
    return err(NO_VERSION);
  }
  const current = liveNote(await db.notes.get(repoId));
  const restored = await writeNote(db, meta, repoId, kept.body);
  if (current !== null && restored !== null && current.body !== kept.body) {
    const swapped = { repoId, body: current.body, savedAt: iso(now) };
    await db.noteVersions.put(
      noteVersionSchema.parse({ ...swapped, noteUpdatedAt: restored.updatedAt }),
    );
  } else {
    await db.noteVersions.delete(repoId);
  }
  return ok(restored);
}

export function createNoteVersionStore(
  db: RepoOrganizerDb,
  deps: NoteVersionDeps = {},
): NoteVersionStore {
  const ctx = userStoreContext(db, deps);
  const clock = deps.clock ?? systemClock;
  return {
    saveFromPage: (repoId, body) => {
      const tooLong = noteTooLong(body);
      if (tooLong !== null) {
        return Promise.resolve(err(tooLong));
      }
      return guardedWrite(ctx, 'notes.saveFromPage', (meta) =>
        db.transaction('rw', [db.notes, db.noteVersions], async () => {
          const now = clock.now();
          await pruneOld(db, now);
          const before = liveNote(await db.notes.get(repoId));
          const after = await writeNote(db, meta, repoId, body);
          if (before !== null && after !== null && after.updatedAt !== before.updatedAt) {
            await keepPrevious(db, now, before, after);
          }
          return ok(after);
        }),
      );
    },
    get: async (repoId) => {
      const kept = await db.noteVersions.get(repoId);
      return kept !== undefined && isFresh(kept, clock.now()) ? kept : null;
    },
    restore: (repoId) =>
      guardedWrite(ctx, 'notes.restore', (meta) =>
        db.transaction('rw', [db.notes, db.noteVersions], () =>
          restoreIn(db, meta, repoId, clock.now()),
        ),
      ),
    prune: () => pruneOld(db, clock.now()),
  };
}
