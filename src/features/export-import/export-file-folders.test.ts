import { describe, expect, it } from 'vitest';
import {
  FILE_STAMP,
  exportFileFixture,
  folderFileFixture,
  v1FileFixture,
} from '../../../tests/fixtures/export-file';
import { folderChain, folderFixture, folderItemFixture } from '../../../tests/fixtures/folders';
import { createTranslator } from '@/shared/i18n/translate';
import type { Result } from '@/shared/result';
import { validateExportFile } from './export-file-schema';
import { importErrorParams, type ImportFileError } from './import-errors';

function failure<T>(result: Result<T, ImportFileError>): ImportFileError {
  if (result.success) {
    throw new Error('Expected a failure.');
  }
  return result.error;
}

/** A folder record as an older file wrote it: no parentId, maybe a sortOrder, no position. */
function legacyFolder(id: string, extra: Readonly<Record<string, unknown>> = {}) {
  const kept = Object.entries(folderFixture(id)).filter(
    ([key]) => key !== 'parentId' && key !== 'position',
  );
  return { ...Object.fromEntries(kept), ...extra };
}

describe('export file: folders (T4.09, T4.14)', () => {
  it('accepts a folder tree with memberships, tombstones and a folder link as it is', () => {
    const file = folderFileFixture();

    expect(validateExportFile(file)).toEqual({ success: true, data: { file, sourceVersion: 2 } });
  });

  it('imports folders without parentId at the top level, positioned by sortOrder or file order', () => {
    const value = {
      ...exportFileFixture(),
      folders: [legacyFolder('f-1', { sortOrder: 5 }), legacyFolder('f-2')],
    };

    const parsed = validateExportFile(value);

    expect(parsed.success && parsed.data.file.folders).toEqual([
      folderFixture('f-1', { position: 5 }),
      folderFixture('f-2', { position: 2048 }),
    ]);
  });

  it('migrates a version 1 file with flat folders and their memberships', () => {
    const value = {
      ...v1FileFixture(),
      folders: [legacyFolder('f-1', { sortOrder: 2 })],
      folderItems: [folderItemFixture('f-1', 101)],
    };

    const parsed = validateExportFile(value);

    expect(parsed).toMatchObject({ success: true, data: { sourceVersion: 1 } });
    expect(parsed.success && parsed.data.file.folders).toEqual([
      folderFixture('f-1', { position: 2 }),
    ]);
    expect(parsed.success && parsed.data.file.folderItems).toEqual([folderItemFixture('f-1', 101)]);
  });

  it.each([
    [
      'a cycle',
      [folderFixture('x', { parentId: 'y' }), folderFixture('y', { parentId: 'x' })],
      { index: 0, id: 'x', issue: 'cycle' },
    ],
    ['a level 5 folder', folderChain(5), { index: 4, id: 'chain-5', issue: 'too-deep' }],
    [
      'two siblings of one name',
      [folderFixture('a', { name: 'Docs' }), folderFixture('b', { name: ' DOCS ' })],
      { index: 1, id: 'b', issue: 'duplicate-name' },
    ],
    [
      'a missing parent',
      [folderFixture('lost', { parentId: 'nowhere' })],
      { index: 0, id: 'lost', issue: 'missing-parent' },
    ],
  ] as const)('rejects a tree with %s, naming the folder', (_label, folders, expected) => {
    expect(failure(validateExportFile({ ...exportFileFixture(), folders }))).toEqual({
      code: 'invalid-tree',
      record: { collection: 'folders', index: expected.index, id: expected.id },
      issue: expected.issue,
      messageKey: 'errors.import.invalidTree',
    });
  });

  it('rejects a live membership or folder link whose folder is not in the file', () => {
    const file = folderFileFixture();
    const strayItem = folderItemFixture('folder-z', 101);
    const strayLink = { ...file.links[1], id: 'link-z', folderId: 'folder-z' };

    expect(
      failure(validateExportFile({ ...file, folderItems: [...file.folderItems, strayItem] })),
    ).toEqual({
      code: 'invalid-record',
      record: { collection: 'folderItems', index: 3, id: 'folder-z:101' },
      paths: ['folderId'],
      messageKey: 'errors.import.invalidRecord',
    });
    expect(failure(validateExportFile({ ...file, links: [...file.links, strayLink] }))).toEqual({
      code: 'invalid-record',
      record: { collection: 'links', index: 2, id: 'link-z' },
      paths: ['folderId'],
      messageKey: 'errors.import.invalidRecord',
    });
    const endedItem = folderItemFixture('folder-z', 101, { deletedAt: FILE_STAMP });
    expect(validateExportFile({ ...file, folderItems: [endedItem] }).success).toBe(true);
  });

  it('refuses a folder or a membership that appears twice, naming the second one', () => {
    const file = folderFileFixture();
    const [first] = file.folderItems;

    expect(
      failure(validateExportFile({ ...file, folders: [...file.folders, file.folders[0]] })),
    ).toMatchObject({ code: 'duplicate-record', record: { collection: 'folders', index: 3 } });
    expect(
      failure(validateExportFile({ ...file, folderItems: [...file.folderItems, first] })),
    ).toMatchObject({
      code: 'duplicate-record',
      record: { collection: 'folderItems', index: 3, id: 'folder-a:102' },
    });
  });

  it('names a membership that fails its schema by folder and repository', () => {
    const file = folderFileFixture();
    const broken = { ...folderItemFixture('folder-a', 101), updatedAt: 'later' };

    expect(failure(validateExportFile({ ...file, folderItems: [broken] }))).toMatchObject({
      code: 'invalid-record',
      record: { collection: 'folderItems', index: 0, id: 'folder-a:101' },
    });
  });

  it('gives the invalid tree error its folder number and id', () => {
    const t = createTranslator('en');
    const folders = [folderFixture('a'), folderFixture('b', { parentId: 'missing' })];
    const error = failure(validateExportFile({ ...exportFileFixture(), folders }));

    expect(importErrorParams(error, t)).toEqual({ collection: 'folders', number: 2, id: 'b' });
  });

  // Phase 4 review M7: a file at the folder cap whose folders form one chain is refused in a
  // moment, not after about n^3 / 3 steps of walking up from every folder.
  it('refuses a file whose 5,000 folders form one chain, quickly', () => {
    const start = performance.now();
    const error = failure(
      validateExportFile({ ...exportFileFixture(), folders: folderChain(5000) }),
    );

    expect(error).toMatchObject({ code: 'invalid-tree', record: { id: 'chain-5' } });
    expect(performance.now() - start).toBeLessThan(3000);
  });
});
