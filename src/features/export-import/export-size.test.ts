import { describe, expect, it } from 'vitest';
import { emptyExportFile } from '../../../tests/fixtures/export-file';
import { MAX_IMPORT_MB, importFileSizeError } from './export-file-schema';
import { exceedsImportLimit, serializeExportFile } from './export';

// Review L4: an export can be larger than an import reads. The export says so, so the user keeps
// it as a backup knowing that, and the UI checks `File.size` before it reads a picked file, so a
// huge file is never read into memory.
const MB = 1024 * 1024;

describe('export and import sizes (review L4)', () => {
  it('tells when the text of an export is larger than an import reads', () => {
    expect(exceedsImportLimit(serializeExportFile(emptyExportFile()))).toBe(false);
    expect(exceedsImportLimit('x'.repeat(MAX_IMPORT_MB * MB + 1))).toBe(true);
    expect(exceedsImportLimit('x'.repeat(MAX_IMPORT_MB * MB))).toBe(false);
  });

  it('refuses a picked file by its size in bytes, before it is read', () => {
    expect(importFileSizeError(MAX_IMPORT_MB * MB)).toBeNull();
    expect(importFileSizeError(MAX_IMPORT_MB * MB + 1)).toEqual({
      code: 'too-large',
      maxMb: MAX_IMPORT_MB,
      messageKey: 'errors.import.tooLarge',
    });
    expect(importFileSizeError(2 * MB, 1)).toMatchObject({ code: 'too-large', maxMb: 1 });
  });
});
