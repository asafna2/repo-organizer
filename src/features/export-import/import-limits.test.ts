import { describe, expect, it } from 'vitest';
import { MAX_IMPORT_MB } from './export-file-schema';
import { exportTooLargeForImport, importSizeError } from './import-limits';

// T3.13: the import refuses a file above the limit by its size, before reading it, and the export
// warns when the file it made is too large to be imported back.

const MB = 1024 * 1024;

describe('importSizeError', () => {
  it('lets a file up to the limit be read', () => {
    expect(importSizeError(0)).toBeNull();
    expect(importSizeError(MAX_IMPORT_MB * MB)).toBeNull();
  });

  it('refuses a larger file with the too-large error and the limit', () => {
    expect(importSizeError(MAX_IMPORT_MB * MB + 1)).toEqual({
      code: 'too-large',
      maxMb: MAX_IMPORT_MB,
      messageKey: 'errors.import.tooLarge',
    });
  });
});

describe('exportTooLargeForImport', () => {
  it('is false for a file the import can read and true above the limit', () => {
    expect(exportTooLargeForImport('{}\n')).toBe(false);
    expect(exportTooLargeForImport('x'.repeat(MAX_IMPORT_MB * MB + 1))).toBe(true);
  });
});
