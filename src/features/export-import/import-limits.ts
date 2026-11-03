// The size limit of an import as the UI checks it (T3.13): the file's size before it is read, and
// whether an export just made is too large to import back. Both delegate to the checks next to
// the file schema and the export, so the UI and the import use one limit.
import { exceedsImportLimit } from './export';
import { importFileSizeError } from './export-file-schema';
import type { ImportError } from './import-errors';

/** The refusal for a file of `size` bytes, before it is read; null when it may be read. */
export function importSizeError(size: number): ImportError | null {
  return importFileSizeError(size);
}

/** Whether an export text is too large for this version to import back. */
export function exportTooLargeForImport(text: string): boolean {
  return exceedsImportLimit(text);
}
