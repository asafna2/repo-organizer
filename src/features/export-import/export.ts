import type { RepoOrganizerDb } from '@/shared/db/db';
import type { ExportFile } from '@/shared/db/types';
import type { MessageKey } from '@/shared/i18n/en';
import type { Logger } from '@/shared/logger';
import type { Result } from '@/shared/result';
import type { Clock } from '@/shared/time/clock';
import type { ExportCollection } from './import-errors';

export interface ExportOptions {
  readonly appVersion: string;
  readonly clock?: Clock;
  readonly logger?: Logger;
}

export type ExportError =
  | { readonly code: 'storage'; readonly messageKey: MessageKey }
  | {
      readonly code: 'invalid-data';
      readonly collection: ExportCollection;
      readonly messageKey: MessageKey;
    };

export function exportUserData(
  db: RepoOrganizerDb,
  options: ExportOptions,
): Promise<Result<ExportFile, ExportError>> {
  throw new Error(`not implemented: ${typeof db} ${typeof options}`);
}

export function serializeExportFile(file: ExportFile): string {
  throw new Error(`not implemented: ${typeof file}`);
}

export function exportFileName(file: ExportFile): string {
  throw new Error(`not implemented: ${typeof file}`);
}
