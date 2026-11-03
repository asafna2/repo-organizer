import type { RepoOrganizerDb } from '@/shared/db/db';
import type { Backup, BackupReason, ExportFile } from '@/shared/db/types';
import type { Clock } from '@/shared/time/clock';

export const MAX_BACKUPS = 3;

export interface BackupInput {
  readonly id: string;
  readonly reason: BackupReason;
  readonly file: ExportFile;
}

export interface BackupStore {
  readonly list: () => Promise<readonly Backup[]>;
  readonly get: (id: string) => Promise<Backup | null>;
  readonly latest: () => Promise<Backup | null>;
}

export function putBackup(db: RepoOrganizerDb, input: BackupInput, clock: Clock): Promise<Backup> {
  throw new Error(`not implemented: ${typeof db} ${typeof input} ${typeof clock}`);
}

export function createBackupStore(db: RepoOrganizerDb): BackupStore {
  throw new Error(`not implemented: ${typeof db}`);
}
