// The rows of `gistNoteBases` (third fix round): per note, the version vector and the text hash
// this device last synced (note-vectors.ts). They belong to one gist (`gistState.vectorGistId`,
// R3-6): kept when the sync is turned off and on again against the same gist, cleared when the
// gist changes or is deleted. A row of an older shape (a stamp of the second fix round) reads as
// no row.
import { z } from 'zod';
import type { RepoOrganizerDb } from '@/shared/db/db';
import type { NoteBase } from '@/shared/db/gist-types';
import { repoIdSchema } from '@/shared/db/user-schema';
import { vectorSchema } from './gist-schemas';
import { loadGistState, updateGistState } from './gist-state-store';

const rowSchema = z.object({
  repoId: repoIdSchema,
  vv: vectorSchema,
  textHash: z.string().min(1).max(32),
});

/** The rows that parse, by repository; a row of another shape is left out. */
export async function loadNoteRows(db: RepoOrganizerDb): Promise<ReadonlyMap<number, NoteBase>> {
  const rows: readonly unknown[] = await db.gistNoteBases.toArray();
  return new Map(
    rows.flatMap((row) => {
      const parsed = rowSchema.safeParse(row);
      return parsed.success ? [[parsed.data.repoId, parsed.data] as const] : [];
    }),
  );
}

/** Makes the rows belong to `gistId`: clears them when they belonged to another gist. */
export async function claimNoteRows(db: RepoOrganizerDb, gistId: string | null): Promise<void> {
  await db.transaction('rw', db.gistNoteBases, db.gistState, async () => {
    if ((await loadGistState(db)).vectorGistId === gistId) {
      return;
    }
    await db.gistNoteBases.clear();
    await updateGistState(db, (state) => ({ ...state, vectorGistId: gistId }));
  });
}
