import type { RepoOrganizerDb } from '@/shared/db/db';
import type { Logger } from '@/shared/logger';
import type { Result } from '@/shared/result';
import type { Clock } from '@/shared/time/clock';
import type { ParsedExportFile } from './export-file-schema';
import type { ImportError } from './import-errors';
import type { ImportMode, ImportPreview } from './import-preview';

export interface ImportOptions {
  readonly appVersion: string;
  readonly clock?: Clock;
  readonly newId?: () => string;
  readonly logger?: Logger;
}

export interface ImportOutcome {
  readonly backupId: string;
  readonly preview: ImportPreview;
}

export function importUserData(
  db: RepoOrganizerDb,
  parsed: ParsedExportFile,
  mode: ImportMode,
  options: ImportOptions,
): Promise<Result<ImportOutcome, ImportError>> {
  throw new Error(
    `not implemented: ${typeof db} ${typeof parsed} ${typeof mode} ${typeof options}`,
  );
}

export function undoImport(
  db: RepoOrganizerDb,
  backupId: string,
  options: Pick<ImportOptions, 'logger'> = {},
): Promise<Result<void, ImportError>> {
  throw new Error(`not implemented: ${typeof db} ${typeof backupId} ${typeof options}`);
}
