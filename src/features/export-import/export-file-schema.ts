import type { ExportFile } from '@/shared/db/types';
import type { Result } from '@/shared/result';
import type { ImportFileError } from './import-errors';

export const EXPORT_FORMAT = 'repo-organizer-export';
export const EXPORT_SCHEMA_VERSION = 2;
export const MAX_IMPORT_MB = 32;

export interface ParsedExportFile {
  readonly file: ExportFile;
  readonly sourceVersion: 1 | 2;
}

export interface ParseOptions {
  readonly maxMb?: number;
}

export function validateExportFile(value: unknown): Result<ParsedExportFile, ImportFileError> {
  throw new Error(`not implemented: ${typeof value}`);
}

export function parseExportFile(
  text: string,
  options: ParseOptions = {},
): Result<ParsedExportFile, ImportFileError> {
  throw new Error(`not implemented: ${typeof text} ${typeof options}`);
}
