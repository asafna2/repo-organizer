// The one row of Gist sync's own state (`gistState`, version 8; PRD 3.7): whether the user turned
// it on, the gist, the last success and error, the stamp high-water mark at the last sync (local
// edits since then make the debounce run, gist-scheduler.ts), the size guard and the repair
// notice. Device state, never exported or synced. Reads fall back to "off" when the row is
// missing or of a wrong shape; writes are checked with Zod.
import { z } from 'zod';
import type { RepoOrganizerDb } from '@/shared/db/db';
import type { GistState } from '@/shared/db/gist-types';
import { isoDateTimeSchema, repoIdSchema } from '@/shared/db/user-schema';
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
  clampedRecords: 0,
  duplicateGists: 0,
  massDelete: null,
  allowMassDeleteToken: null,
  vectorGistId: null,
  waitingNotes: [],
  waitingNoteCount: 0,
  unwritableNotes: [],
};

/** The most waiting repositories the state lists (round 3 review L3-1); the count says the rest. */
export const MAX_WAITING_KEPT = 1000;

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
    // Fix round: fields added later read as their defaults on an older row.
    clampedRecords: z.number().int().nonnegative().default(0),
    duplicateGists: z.number().int().nonnegative().default(0),
    massDelete: z
      .object({
        counts: z.record(z.string().max(32), z.number().int().nonnegative()),
        token: z.string().max(1000),
        at: isoDateTimeSchema,
      })
      .readonly()
      .nullable()
      .catch(null)
      .default(null),
    allowMassDeleteToken: z.string().max(1000).nullable().default(null),
    waitingNotes: z.array(repoIdSchema).max(MAX_WAITING_KEPT).readonly().default([]),
    waitingNoteCount: z.number().int().nonnegative().default(0),
    unwritableNotes: z.array(repoIdSchema).max(MAX_WAITING_KEPT).readonly().default([]),
    vectorGistId: z
      .string()
      .regex(/^[A-Za-z\d]{1,64}$/u)
      .nullable()
      .default(null),
  })
  .readonly();

/**
 * The row, or "off" when there is none. A row of a wrong shape also reads as off, with an error
 * the screen shows (code review L7), so the sync never turns itself off without a word.
 */
export async function loadGistState(db: RepoOrganizerDb): Promise<GistState> {
  const row: unknown = await db.gistState.get('gist');
  const parsed = gistStateSchema.safeParse(row);
  if (parsed.success || row === undefined) {
    return parsed.success ? parsed.data : INITIAL_GIST_STATE;
  }
  const at = new Date().toISOString();
  return {
    ...INITIAL_GIST_STATE,
    lastError: { code: 'state', messageKey: 'errors.gist.unexpected', at },
  };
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
