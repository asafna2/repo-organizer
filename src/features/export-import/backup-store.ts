// Automatic backups before an import (FR-05, T3.12; PRD 3.4): a backup is a whole export file of
// the user data as it was, in the `backups` table, and only the newest three stay. Undo of an
// import restores one (import.ts). `createdAt` is a stamp after the newest backup, so the order
// holds when two backups land in the same millisecond or the clock goes back. The file itself is
// built from records that passed their schemas (export.ts); undo checks it again before restoring.
import { z } from 'zod';
import type { RepoOrganizerDb } from '@/shared/db/db';
import type { Backup, BackupReason, ExportFile } from '@/shared/db/types';
import { isoDateTimeSchema, recordIdSchema } from '@/shared/db/user-schema';
import { nextStamp } from '@/shared/sync-meta/stamp';
import type { Clock } from '@/shared/time/clock';

/** PRD 3.4: the three most recent backups are kept. */
export const MAX_BACKUPS = 3;

export interface BackupInput {
  readonly id: string;
  readonly reason: BackupReason;
  readonly file: ExportFile;
}

export interface BackupStore {
  /** Every kept backup, newest first. */
  readonly list: () => Promise<readonly Backup[]>;
  readonly get: (id: string) => Promise<Backup | null>;
  readonly latest: () => Promise<Backup | null>;
  /** The kept backups, newest first, without reading their files (review L7). */
  readonly summaries: () => Promise<readonly BackupSummary[]>;
}

export type BackupSummary = Pick<Backup, 'id' | 'createdAt'>;

const backupFieldsSchema = z.object({
  id: recordIdSchema,
  createdAt: isoDateTimeSchema,
  reason: z.literal('import'),
});

/**
 * Stores a backup and deletes all but the newest MAX_BACKUPS. Run it inside the transaction of
 * the operation it protects (it must cover `backups`), so both commit or roll back together.
 */
export async function putBackup(
  db: RepoOrganizerDb,
  input: BackupInput,
  clock: Clock,
): Promise<Backup> {
  // The newest time from the index only: a backup file can be up to 32 MB (review L7).
  const newest = await db.backups.orderBy('createdAt').lastKey();
  const createdAt = nextStamp(clock.now(), [typeof newest === 'string' ? newest : null]);
  backupFieldsSchema.parse({ id: input.id, createdAt, reason: input.reason });
  const backup: Backup = { id: input.id, createdAt, reason: input.reason, file: input.file };
  await db.backups.put(backup);
  const ids = await db.backups.orderBy('createdAt').primaryKeys();
  await db.backups.bulkDelete(ids.slice(0, Math.max(0, ids.length - MAX_BACKUPS)));
  return backup;
}

/** Ids and times from the `createdAt` index and the primary keys, newest first; no file is read. */
async function readSummaries(db: RepoOrganizerDb): Promise<readonly BackupSummary[]> {
  const times = await db.backups.orderBy('createdAt').keys();
  const ids = await db.backups.orderBy('createdAt').primaryKeys();
  const summaries = ids.flatMap((id, index) => {
    const createdAt = times[index];
    return typeof createdAt === 'string' ? [{ id, createdAt }] : [];
  });
  return summaries.toReversed();
}

export function createBackupStore(db: RepoOrganizerDb): BackupStore {
  return {
    list: () => db.backups.orderBy('createdAt').reverse().toArray(),
    get: async (id) => (await db.backups.get(id)) ?? null,
    latest: async () => (await db.backups.orderBy('createdAt').last()) ?? null,
    summaries: () => readSummaries(db),
  };
}
