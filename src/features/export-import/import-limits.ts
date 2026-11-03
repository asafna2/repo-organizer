// The size limit of an import as the UI checks it (T3.13): the file's size before it is read, and
// whether an export just made is too large to import back. These are the UI's only uses of the
// limit; the Phase 3 logic fixes add `importFileSizeError(size)` and `exceedsImportLimit(text)`
// next to the file schema, and these two functions then become calls to them.
import { MAX_IMPORT_MB } from './export-file-schema';
import { tooLarge, type ImportError } from './import-errors';

const BYTES_PER_MB = 1024 * 1024;
const CHARS_PER_MB = 1024 * 1024;

/** The refusal for a file of `size` bytes, before it is read; null when it may be read. */
export function importSizeError(size: number): ImportError | null {
  return size > MAX_IMPORT_MB * BYTES_PER_MB ? tooLarge(MAX_IMPORT_MB) : null;
}

/** Whether an export text is too large for this version to import back. */
export function exportTooLargeForImport(text: string): boolean {
  return text.length > MAX_IMPORT_MB * CHARS_PER_MB;
}
