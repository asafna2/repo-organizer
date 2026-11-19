// The one row of Gist sync's own state (`gistState`, version 8; PRD 3.7): whether the user turned
// it on, the gist, the last success and error, the stamp high-water mark at the last sync (local
// edits since then make the debounce run, gist-scheduler.ts), the size guard and the repair
// notice. Device state, never exported or synced. Reads fall back to "off" when the row is
// missing or of a wrong shape; writes are checked with Zod.
import { z } from 'zod';
import type { RepoOrganizerDb } from '@/shared/db/db';
import type { GistState } from '@/shared/db/gist-types';
import { isoDateTimeSchema } from '@/shared/db/user-schema';
import { messageKeySchema } from '@/shared/messaging/protocol-gist';

export const INITIAL_GIST_STATE: GistState = {
  key: 'gist',
  enabled: false,
  phase: 'off',
  gistId: null,
  htmlUrl: null,
  lastSyncedAt: null,
  lastAttemptAt: null,
  lastError: null,
  syncedStamp: null,
  nearLimit: false,
  repairNotice: null,
  skippedRecords: 0,
};

export const gistStateSchema: z.ZodType<GistState> = z
  .object({
    key: z.literal('gist'),
    enabled: z.boolean(),
    phase: z.enum(['off', 'idle', 'running', 'error']),
    gistId: z
      .string()
      .regex(/^[A-Za-z\d]{1,64}$/u)
      .nullable(),
    htmlUrl: z.string().max(2048).nullable(),
    lastSyncedAt: isoDateTimeSchema.nullable(),
    lastAttemptAt: isoDateTimeSchema.nullable(),
    lastError: z
      .object({
        code: z.string().max(64),
        messageKey: messageKeySchema,
        at: isoDateTimeSchema,
      })
      .readonly()
      .nullable(),
    syncedStamp: isoDateTimeSchema.nullable(),
    nearLimit: z.boolean(),
    repairNotice: z
      .object({ count: z.number().int().positive(), at: isoDateTimeSchema })
      .readonly()
      .nullable(),
    skippedRecords: z.number().int().nonnegative(),
  })
  .readonly();

export async function loadGistState(db: RepoOrganizerDb): Promise<GistState> {
  const parsed = gistStateSchema.safeParse(await db.gistState.get('gist'));
  return parsed.success ? parsed.data : INITIAL_GIST_STATE;
}

export async function saveGistState(db: RepoOrganizerDb, state: GistState): Promise<GistState> {
  const checked = gistStateSchema.parse(state);
  await db.gistState.put(checked);
  return checked;
}

/** Reads, changes and writes the row in one transaction. */
export function updateGistState(
  db: RepoOrganizerDb,
  change: (state: GistState) => GistState,
): Promise<GistState> {
  return db.transaction('rw', db.gistState, async () =>
    saveGistState(db, change(await loadGistState(db))),
  );
}
