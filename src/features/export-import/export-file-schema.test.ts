import { describe, expect, it } from 'vitest';
import {
  FILE_META,
  emptyExportFile,
  exportFileFixture,
  fileFollowUp,
  linkFixture,
  v1FileFixture,
} from '../../../tests/fixtures/export-file';
import { createTranslator } from '@/shared/i18n/translate';
import type { Result } from '@/shared/result';
import { MAX_IMPORT_MB, parseExportFile, validateExportFile } from './export-file-schema';
import { importErrorParams, unsupportedContent, type ImportFileError } from './import-errors';

const json = (value: unknown) => JSON.stringify(value);

function failure<T>(result: Result<T, ImportFileError>): ImportFileError {
  if (result.success) {
    throw new Error('Expected a failure.');
  }
  return result.error;
}

describe('export-file-schema: version 2 files (T3.10, T3.21)', () => {
  it('accepts a complete version 2 file as it is, links, saved repos and import batches included', () => {
    const file = exportFileFixture();

    expect(parseExportFile(json(file))).toEqual({
      success: true,
      data: { file, sourceVersion: 2 },
    });
  });

  it('accepts a file without user records', () => {
    const file = emptyExportFile();

    expect(validateExportFile(file)).toEqual({ success: true, data: { file, sourceVersion: 2 } });
  });

  it('drops unknown keys of records instead of storing them', () => {
    const file = exportFileFixture();
    const withExtra = { ...file, tags: file.tags.map((tag) => ({ ...tag, extra: 'x' })) };

    expect(validateExportFile(withExtra)).toEqual({
      success: true,
      data: { file, sourceVersion: 2 },
    });
  });

  it('rejects a future schema version, so a newer file never imports half-understood', () => {
    for (const version of [3, 4, 99]) {
      expect(
        failure(parseExportFile(json({ ...exportFileFixture(), schemaVersion: version }))),
      ).toEqual({ code: 'future-version', version, messageKey: 'errors.import.futureVersion' });
    }
  });
});

describe('export-file-schema: version 1 files (import migration)', () => {
  it('imports a version 1 file with empty links, saved repositories and import batches', () => {
    const result = parseExportFile(json(v1FileFixture()));

    expect(result).toEqual({
      success: true,
      data: {
        file: exportFileFixture({ links: [], savedRepos: [], importBatches: [] }),
        sourceVersion: 1,
      },
    });
  });
});

describe('export-file-schema: files that are refused', () => {
  it('refuses text that is not JSON', () => {
    expect(failure(parseExportFile('{"format": "repo-organizer-export",'))).toEqual({
      code: 'not-json',
      messageKey: 'errors.import.notJson',
    });
  });

  it('refuses a file over the size limit before it parses it', () => {
    expect(MAX_IMPORT_MB).toBeGreaterThanOrEqual(16);
    const text = json(exportFileFixture());

    expect(failure(parseExportFile(text, { maxMb: 0.0001 }))).toEqual({
      code: 'too-large',
      maxMb: 0.0001,
      messageKey: 'errors.import.tooLarge',
    });
    expect(parseExportFile(text, { maxMb: 1 }).success).toBe(true);
  });

  it('refuses JSON that is not an export file of this extension', () => {
    const values = [null, 42, 'text', [], {}, { format: 'other-export', schemaVersion: 2 }];

    for (const value of values) {
      expect(failure(validateExportFile(value))).toEqual({
        code: 'not-export',
        messageKey: 'errors.import.notExport',
      });
    }
  });

  it('refuses an export file whose version or top-level fields are broken', () => {
    const file = exportFileFixture();
    const broken = [
      { ...file, schemaVersion: 'two' },
      { ...file, schemaVersion: 0 },
      { ...file, schemaVersion: 1.5 },
      { ...file, tags: undefined },
      { ...file, exportedAt: 'yesterday' },
      { ...file, links: 'none' },
    ];

    for (const value of broken) {
      expect(failure(validateExportFile(value))).toMatchObject({
        code: 'malformed',
        messageKey: 'errors.import.malformed',
      });
    }
  });

  it('names the record that fails its schema by collection, position and id', () => {
    const file = exportFileFixture();
    const tags = [file.tags[0], { ...file.tags[1], color: 'neon' }];

    expect(failure(validateExportFile({ ...file, tags }))).toEqual({
      code: 'invalid-record',
      record: { collection: 'tags', index: 1, id: 'tag-b' },
      paths: ['color'],
      messageKey: 'errors.import.invalidRecord',
    });
  });

  it('names records keyed by repository, and leaves out an id that is not a plain id', () => {
    const file = exportFileFixture();

    expect(
      failure(validateExportFile({ ...file, notes: [{ ...file.notes[0], body: 7 }] })),
    ).toMatchObject({ record: { collection: 'notes', index: 0, id: '101' } });
    expect(
      failure(validateExportFile({ ...file, repoTags: [{ ...file.repoTags[0], origin: 'x' }] })),
    ).toMatchObject({ record: { collection: 'repoTags', index: 0, id: '101:tag-a' } });
    expect(
      failure(validateExportFile({ ...file, links: [{ id: 'javascript:alert(1)' }] })),
    ).toMatchObject({ record: { collection: 'links', index: 0, id: null } });
  });

  it('rejects the whole file for one link with a forbidden scheme, naming the link', () => {
    const urls = [
      'javascript:alert(1)',
      '  JAVASCRIPT:alert(1)',
      'data:text/html,hi',
      'file:///etc/hosts',
      'chrome://settings',
      'blob:https://example.com/x',
      'about:blank',
    ];

    for (const url of urls) {
      const links = [linkFixture(), linkFixture({ id: 'link-bad', url })];
      const error = failure(validateExportFile({ ...exportFileFixture(), links }));

      expect(error).toEqual({
        code: 'forbidden-link',
        record: { collection: 'links', index: 1, id: 'link-bad' },
        issue: 'scheme',
        messageKey: 'errors.import.forbiddenLink',
      });
      expect(JSON.stringify(error)).not.toContain(url.trim().slice(0, 8));
    }
  });

  it('rejects a link with a user name or a password the same way', () => {
    const links = [linkFixture({ id: 'link-pw', url: 'https://user:secret@example.com/' })];

    expect(failure(validateExportFile({ ...exportFileFixture(), links }))).toEqual({
      code: 'forbidden-link',
      record: { collection: 'links', index: 0, id: 'link-pw' },
      issue: 'credentials',
      messageKey: 'errors.import.forbiddenLink',
    });
  });

  it('checks the links before the other records, so a forbidden link is always named', () => {
    const file = exportFileFixture();
    const value = {
      ...file,
      tags: [{ ...file.tags[0], color: 'neon' }],
      links: [linkFixture({ id: 'link-js', url: 'javascript:void(0)' })],
    };

    expect(failure(validateExportFile(value))).toMatchObject({ code: 'forbidden-link' });
  });

  it('refuses a record that appears twice, naming the second one', () => {
    const file = exportFileFixture();
    const tag = file.tags[0];
    const cases = [
      { tags: [tag, { ...tag, name: 'Other', normalized: 'other' }] },
      { tags: [tag, { ...tag, id: 'tag-z' }] },
      { repoTags: [file.repoTags[0], file.repoTags[0]] },
      { notes: [file.notes[0], { ...file.notes[0], body: 'again' }] },
      { links: [linkFixture(), linkFixture({ url: 'https://example.com/' })] },
      { savedRepos: [file.savedRepos[0], file.savedRepos[0]] },
      { importBatches: [file.importBatches[0], file.importBatches[0]] },
      { repoRefs: [file.repoRefs[0], file.repoRefs[0]] },
    ];

    for (const overrides of cases) {
      expect(failure(validateExportFile({ ...file, ...overrides }))).toMatchObject({
        code: 'duplicate-record',
        record: { index: 1 },
        messageKey: 'errors.import.duplicateRecord',
      });
    }
  });

  it('refuses a tag on a repository whose tag is not in the file', () => {
    const file = exportFileFixture();
    const repoTags = [{ repoId: 103, tagId: 'tag-missing', origin: 'manual', ...FILE_META }];

    expect(failure(validateExportFile({ ...file, repoTags }))).toEqual({
      code: 'invalid-record',
      record: { collection: 'repoTags', index: 0, id: '103:tag-missing' },
      paths: ['tagId'],
      messageKey: 'errors.import.invalidRecord',
    });
  });

  it('reads follow-ups with the store schema and refuses one that fires at the wrong time (P5)', () => {
    const file = exportFileFixture();
    const wrong = {
      ...file,
      followUps: [fileFollowUp({ nextFireAt: '2026-11-09T07:00:00.000Z' })],
    };

    expect(validateExportFile(file)).toEqual({ success: true, data: { file, sourceVersion: 2 } });
    expect(failure(validateExportFile(wrong))).toEqual({
      code: 'invalid-record',
      record: { collection: 'followUps', index: 0, id: '101' },
      paths: ['nextFireAt'],
      messageKey: 'errors.import.invalidRecord',
    });
  });

  it('refuses two follow-ups of one repository and canonicalizes their instants (P5)', () => {
    const twice = exportFileFixture({ followUps: [fileFollowUp(), fileFollowUp()] });
    const short = exportFileFixture({
      followUps: [fileFollowUp({ dueAt: '2026-11-02T07:00:00Z', lastNotifiedAt: null })],
    });

    expect(failure(validateExportFile(twice))).toMatchObject({
      code: 'duplicate-record',
      record: { collection: 'followUps', index: 1, id: '101' },
    });
    const parsed = validateExportFile(short);
    expect(parsed.success && parsed.data.file.followUps[0]?.dueAt).toBe('2026-11-02T07:00:00.000Z');
  });
});

describe('importErrorParams', () => {
  const t = createTranslator('en');

  it('names the record with its collection label, a 1-based number and its id', () => {
    const links = [linkFixture(), linkFixture({ id: 'link-bad', url: 'javascript:alert(1)' })];
    const error = failure(validateExportFile({ ...exportFileFixture(), links }));

    expect(importErrorParams(error, t)).toEqual({ collection: 'links', number: 2, id: 'link-bad' });
    // A string parameter is wrapped in Unicode isolates (U+2068, U+2069), so it cannot reorder
    // the message around it (translate.ts).
    expect(t(error.messageKey, importErrorParams(error, t))).toBe(
      'The file was not imported: link 2 (id ⁨link-bad⁩) is not an http or https address. Nothing was changed.',
    );
  });

  it('gives the version, the size limit and the collection of the other errors', () => {
    const future = failure(validateExportFile({ ...exportFileFixture(), schemaVersion: 3 }));
    const large = failure(parseExportFile('{}', { maxMb: 0.000001 }));
    const unsupported = unsupportedContent('followUps');
    const unnamed = failure(validateExportFile({ ...exportFileFixture(), links: [{}] }));

    expect(importErrorParams(future, t)).toEqual({ version: 3 });
    expect(importErrorParams(large, t)).toEqual({ max: 0.000001 });
    expect(importErrorParams(unsupported, t)).toEqual({ collection: 'follow-up dates' });
    expect(importErrorParams(unnamed, t)).toEqual({ collection: 'links', number: 1, id: '-' });
    expect(importErrorParams(failure(parseExportFile('x')), t)).toEqual({});
  });
});
