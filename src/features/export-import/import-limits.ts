// The size limit of an import as the UI checks it.
import type { ImportError } from './import-errors';

/** The refusal for a file of `size` bytes, before it is read; null when it may be read. */
export function importSizeError(size: number): ImportError | null {
  throw new Error(`not implemented: ${String(size)}`);
}

/** Whether an export text is too large for this version to import back. */
export function exportTooLargeForImport(text: string): boolean {
  throw new Error(`not implemented: ${String(text.length)}`);
}
