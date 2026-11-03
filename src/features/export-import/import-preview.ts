import type { RepoOrganizerDb } from '@/shared/db/db';
import type { IsoDateTime } from '@/shared/db/types';
import type { Result } from '@/shared/result';
import type { ParsedExportFile } from './export-file-schema';
import type { ImportError } from './import-errors';
import type { UserDataCollection, UserDataSnapshot } from './user-data-snapshot';

export type ImportMode = 'merge' | 'replace';

export interface CollectionPreview {
  readonly added: number;
  readonly updated: number;
  readonly unchanged: number;
  readonly removed: number;
}

export interface ImportPreview {
  readonly mode: ImportMode;
  readonly sourceVersion: 1 | 2;
  readonly exportedAt: IsoDateTime;
  readonly appVersion: string;
  readonly collections: Readonly<Record<UserDataCollection, CollectionPreview>>;
  readonly unknownRepos: number;
}

export interface ImportPlan {
  readonly preview: ImportPreview;
  readonly writes: UserDataSnapshot;
  readonly clearFirst: boolean;
}

export function planImport(
  current: UserDataSnapshot,
  knownRepoIds: ReadonlySet<number>,
  parsed: ParsedExportFile,
  mode: ImportMode,
): ImportPlan {
  throw new Error(
    `not implemented: ${typeof current} ${typeof knownRepoIds} ${typeof parsed} ${typeof mode}`,
  );
}

export function previewImport(
  db: RepoOrganizerDb,
  parsed: ParsedExportFile,
  mode: ImportMode,
): Promise<Result<ImportPreview, ImportError>> {
  throw new Error(`not implemented: ${typeof db} ${typeof parsed} ${typeof mode}`);
}
