import { describe, expect, it, vi } from 'vitest';
import {
  FILE_META,
  exportFileFixture,
  fileFollowUp,
  folderFileFixture,
  linkFixture,
} from '../../../tests/fixtures/export-file';
import { repoTagRecordSchema } from '@/shared/db/user-schema';
import { createTranslator } from '@/shared/i18n/translate';
import type { Result } from '@/shared/result';
import { parseExportFile, validateExportFile } from './export-file-schema';
import { importErrorParams, type ImportFileError } from './import-errors';

// The import boundary against hostile or broken files, beyond the record schemas: stamps from the
// future (review M3) and collections larger than the product allows (review M5).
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

  it('refuses a folder or a folder membership stamped more than a day after the import', () => {
    const tree = folderFileFixture();
    const [research, papers, old] = tree.folders;
    const [item, ...otherItems] = tree.folderItems;
    const cases = [
      [
        { folders: [research, { ...papers, updatedAt: late }, old] },
        { collection: 'folders', index: 1, id: 'folder-b' },
      ],
      [
        { folderItems: [{ ...item, deletedAt: late, updatedAt: late }, ...otherItems] },
        { collection: 'folderItems', index: 0, id: 'folder-a:102' },
      ],
    ] as const;

    for (const [overrides, record] of cases) {
      const text = json({ ...tree, ...overrides });

      expect(failure(parseExportFile(text, { now: IMPORT_NOW }))).toEqual({
        code: 'future-stamp',
        record,
        messageKey: 'errors.import.futureStamp',
      });
    }
  });

  it('refuses a follow-up stamped more than a day after the import (P5)', () => {
    const tombstone = { reason: null, snoozedUntil: null, nextFireAt: null, deletedAt: late };
    const cases = [
      [[fileFollowUp({ updatedAt: late })], { collection: 'followUps', index: 0, id: '101' }],
      [
        [fileFollowUp(), fileFollowUp({ repoId: 102, ...tombstone })],
        { collection: 'followUps', index: 1, id: '102' },
      ],
    ] as const;

    for (const [followUps, record] of cases) {
      const text = json({ ...file, followUps });

      expect(failure(parseExportFile(text, { now: IMPORT_NOW }))).toEqual({
        code: 'future-stamp',
        record,
        messageKey: 'errors.import.futureStamp',
      });
    }
  });

  it('takes follow-up dates far after the import: a fire time is not a stamp (P5)', () => {
    const nextYear = '2027-11-03T07:00:00.000Z';
    const later = fileFollowUp({ dueAt: nextYear, snoozedUntil: nextYear, nextFireAt: nextYear });
    const text = json({ ...file, followUps: [later] });

    expect(parseExportFile(text, { now: IMPORT_NOW }).success).toBe(true);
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

describe('export-file-schema: collection sizes (review M5)', () => {
  const LIMITS = [
    ['repoRefs', 50_000],
    ['tags', 5000],
    ['repoTags', 200_000],
    ['notes', 50_000],
    ['followUps', 50_000],
    ['links', 100_000],
    ['savedRepos', 50_000],
    ['importBatches', 1000],
  ] as const;

  it('refuses a collection larger than the product allows, before it reads a record', () => {
    for (const [collection, max] of LIMITS) {
      const value = { ...exportFileFixture(), [collection]: new Array<number>(max + 1).fill(0) };

      expect(failure(validateExportFile(value))).toEqual({
        code: 'too-many',
        collection,
        max,
        messageKey: 'errors.import.tooMany',
      });
    }
  });

  it('stops at the first record that fails, instead of checking every other one', () => {
    const safeParse = vi.spyOn(repoTagRecordSchema, 'safeParse');
    const value = { ...exportFileFixture(), repoTags: new Array<number>(150_000).fill(0) };

    expect(failure(validateExportFile(value))).toMatchObject({
      code: 'invalid-record',
      record: { collection: 'repoTags', index: 0, id: null },
    });
    expect(safeParse).toHaveBeenCalledTimes(1);
  });

  it('names the collection and its limit in the message', () => {
    const t = createTranslator('en');
    const error = failure(
      validateExportFile({ ...exportFileFixture(), tags: new Array<number>(5001).fill(0) }),
    );

    expect(importErrorParams(error, t)).toEqual({ collection: 'tags', max: 5000 });
  });
});

// Review M6: the import holds tags to the store's own name rules (one rule for the stores, import
// and Gist sync), so a file cannot bring look-alike tags, and it cleans link titles.
describe('export-file-schema: tag names and link titles (review M6)', () => {
  const file = exportFileFixture();
  const [tag, otherTag] = file.tags;

  it('refuses a tag whose name is not clean, too long, or not matched by its normalized form', () => {
    const names = [
      { name: 'Rust', normalized: 'x1' },
      { name: 'rust‮', normalized: 'rust‮' },
      { name: 'a​b', normalized: 'a​b' },
      { name: ' padded', normalized: ' padded' },
      { name: 'two  spaces', normalized: 'two  spaces' },
      { name: 'x'.repeat(41), normalized: 'x'.repeat(41) },
    ];

    for (const patch of names) {
      const value = { ...file, tags: [{ ...tag, ...patch }, otherTag] };

      expect(failure(validateExportFile(value))).toMatchObject({
        code: 'invalid-record',
        record: { collection: 'tags', index: 0, id: 'tag-a' },
      });
    }
  });

  it('refuses two spellings of one name, which the stores keep as one tag', () => {
    const tags = [
      { ...tag, name: 'Rust', normalized: 'rust' },
      { ...otherTag, name: 'rust', normalized: 'rust' },
    ];

    expect(failure(validateExportFile({ ...file, tags }))).toMatchObject({
      code: 'duplicate-record',
      record: { collection: 'tags', index: 1, id: 'tag-b' },
    });
  });

  it('cleans link titles: control characters and bidi controls go', () => {
    const links = [linkFixture({ title: '‮Spec\n\u0000 draft' })];

    const parsed = validateExportFile({ ...file, links });

    expect(parsed.success && parsed.data.file.links[0]?.title).toBe('Spec draft');
  });
});

describe('export-file-schema: more forbidden link forms (review L9)', () => {
  it('rejects chrome-extension and mailto links as forbidden schemes', () => {
    for (const url of ['chrome-extension://abcdef/page.html', 'mailto:someone@example.com']) {
      const links = [linkFixture({ url })];

      expect(failure(validateExportFile({ ...exportFileFixture(), links }))).toMatchObject({
        code: 'forbidden-link',
        issue: 'scheme',
      });
    }
  });

  it('rejects schemes split by a tab, a newline or a NUL, which a URL parser could join', () => {
    for (const url of ['java\tscript:alert(1)', 'java\nscript:alert(1)', 'javascript\u0000:x']) {
      const links = [linkFixture({ url })];
      const result = validateExportFile({ ...exportFileFixture(), links });

      expect(result.success).toBe(false);
    }
  });
});

// Review M2: a file must keep the store's rules per owner: no URL twice among the live links of
// one owner, and at most 50 live links each. A merge may still pass 50 (PRD 3.7).
describe('export-file-schema: link rules per owner (review M2)', () => {
  const url = 'https://example.com/same';
  const owned = (count: number, repoId = 101) =>
    Array.from({ length: count }, (_, index) =>
      linkFixture({
        id: `link-${String(repoId)}-${String(index)}`,
        repoId,
        url: `https://example.com/${String(repoId)}/${String(index)}`,
      }),
    );

  it('refuses two live links with one URL on one owner, naming the second', () => {
    const links = [linkFixture({ id: 'link-a', url }), linkFixture({ id: 'link-b', url })];

    expect(failure(validateExportFile({ ...exportFileFixture(), links }))).toEqual({
      code: 'duplicate-record',
      record: { collection: 'links', index: 1, id: 'link-b' },
      messageKey: 'errors.import.duplicateRecord',
    });
  });

  it('accepts one URL on two owners, or next to a removed link of the same owner', () => {
    const links = [
      linkFixture({ id: 'link-a', url }),
      linkFixture({ id: 'link-b', url, repoId: 102 }),
      linkFixture({ id: 'link-c', url, deletedAt: FILE_META.updatedAt }),
    ];

    expect(validateExportFile({ ...exportFileFixture(), links }).success).toBe(true);
  });

  it('refuses more than 50 live links on one owner, naming the 51st', () => {
    const t = createTranslator('en');
    const links = [...owned(50), ...owned(3, 102), ...owned(51).slice(50)];

    const error = failure(validateExportFile({ ...exportFileFixture(), links }));

    expect(error).toEqual({
      code: 'too-many-links',
      record: { collection: 'links', index: 53, id: 'link-101-50' },
      max: 50,
      messageKey: 'errors.import.tooManyLinks',
    });
    expect(importErrorParams(error, t)).toEqual({
      collection: 'links',
      number: 54,
      id: 'link-101-50',
      max: 50,
    });
    expect(validateExportFile({ ...exportFileFixture(), links: owned(50) }).success).toBe(true);
  });
});
