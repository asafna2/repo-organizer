import { describe, expect, it } from 'vitest';
import { FILE_META, exportFileFixture, linkFixture } from '../../../tests/fixtures/export-file';
import { createTranslator } from '@/shared/i18n/translate';
import type { Result } from '@/shared/result';
import { parseExportFile, validateExportFile } from './export-file-schema';
import { importErrorParams, type ImportFileError } from './import-errors';

// The import boundary against hostile or broken files, beyond the record schemas: stamps from the
// future (review M3).
const json = (value: unknown) => JSON.stringify(value);
const IMPORT_NOW = Date.parse('2026-11-03T10:00:00.000Z');
const DAY_MS = 24 * 60 * 60_000;
const iso = (ms: number) => new Date(ms).toISOString();

function failure<T>(result: Result<T, ImportFileError>): ImportFileError {
  if (result.success) {
    throw new Error('Expected a failure.');
  }
  return result.error;
}

describe('export-file-schema: stamps from the future (review M3)', () => {
  const late = iso(IMPORT_NOW + DAY_MS + 1);
  const file = exportFileFixture();
  const [tag, otherTag] = file.tags;
  const [repoTag, otherRepoTag] = file.repoTags;
  const [saved] = file.savedRepos;
  const [batch] = file.importBatches;
  // Both tags stay in the file, so its tags on repositories still have their tags.
  const lateTags = [{ ...tag, updatedAt: late }, otherTag];

  it('refuses a record stamped more than a day after the import, naming the record', () => {
    const cases = [
      [{ tags: lateTags }, { collection: 'tags', index: 0, id: 'tag-a' }],
      [
        { repoTags: [{ ...repoTag, deletedAt: late, updatedAt: late }, otherRepoTag] },
        { collection: 'repoTags', index: 0, id: '101:tag-a' },
      ],
      [
        { links: [linkFixture({ createdAt: late })] },
        { collection: 'links', index: 0, id: 'link-a' },
      ],
      [
        { savedRepos: [{ ...saved, savedAt: late }] },
        { collection: 'savedRepos', index: 0, id: '102' },
      ],
      [
        { importBatches: [{ ...batch, createdAt: late }] },
        { collection: 'importBatches', index: 0, id: 'batch-a' },
      ],
      [
        { notes: [{ ...file.notes[0], updatedAt: '9999-12-31T23:59:59.999Z' }] },
        { collection: 'notes', index: 0, id: '101' },
      ],
    ] as const;

    for (const [overrides, record] of cases) {
      const text = json({ ...file, ...overrides });

      expect(failure(parseExportFile(text, { now: IMPORT_NOW }))).toEqual({
        code: 'future-stamp',
        record,
        messageKey: 'errors.import.futureStamp',
      });
    }
  });

  it('refuses a file exported more than a day after the import time', () => {
    const text = json({ ...file, exportedAt: late });

    expect(failure(parseExportFile(text, { now: IMPORT_NOW }))).toEqual({
      code: 'future-stamp',
      record: null,
      messageKey: 'errors.import.futureExport',
    });
  });

  it('accepts stamps up to a day ahead, the clock skew of another device', () => {
    const ahead = iso(IMPORT_NOW + DAY_MS);
    const value = {
      ...file,
      exportedAt: ahead,
      tags: [{ ...tag, updatedAt: ahead }, file.tags[1]],
    };

    expect(parseExportFile(json(value), { now: IMPORT_NOW }).success).toBe(true);
  });

  it('checks against the clock when no time is given, and skips the check for stored backups', () => {
    const farFuture = {
      ...file,
      tags: [{ ...tag, ...FILE_META, updatedAt: '2999-01-01T00:00:00Z' }, otherTag],
    };

    expect(failure(parseExportFile(json(farFuture)))).toMatchObject({ code: 'future-stamp' });
    expect(failure(validateExportFile(farFuture, { now: IMPORT_NOW }))).toMatchObject({
      code: 'future-stamp',
    });
    expect(validateExportFile(farFuture).success).toBe(true);
  });

  it('names the record in the message, and the file when the export date is late', () => {
    const t = createTranslator('en');
    const record = failure(parseExportFile(json({ ...file, tags: lateTags }), { now: IMPORT_NOW }));
    const whole = failure(
      parseExportFile(json({ ...file, exportedAt: late }), { now: IMPORT_NOW }),
    );

    expect(importErrorParams(record, t)).toEqual({ collection: 'tags', number: 1, id: 'tag-a' });
    expect(importErrorParams(whole, t)).toEqual({});
  });
});
