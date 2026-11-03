import { describe, expect, it } from 'vitest';
import { folderFixture, folderItemFixture } from '../../../tests/fixtures/folders';
import { FOLDER_NAME_MAX } from './folder-name';
import {
  FOLDER_DESCRIPTION_MAX,
  folderItemRecordSchema,
  folderRecordSchema,
} from './folder-schema';

describe('folderRecordSchema (PRD 3.3, FR-18)', () => {
  it('accepts a top-level folder and a subfolder, and returns a frozen record', () => {
    const top = folderFixture('folder-1', { name: 'מחקר', description: 'Papers' });
    const child = folderFixture('folder-2', { parentId: 'folder-1', position: 0.5 });

    expect(folderRecordSchema.parse(top)).toEqual(top);
    expect(folderRecordSchema.parse(child)).toEqual(child);
    expect(Object.isFrozen(folderRecordSchema.parse(top))).toBe(true);
  });

  it('accepts a folder mapped to a GitHub List (Phase 9 shape)', () => {
    const githubList = { listId: 'UL_1', name: 'Reading', isPrivate: true, lastPushedAt: null };

    expect(folderRecordSchema.safeParse(folderFixture('f', { githubList })).success).toBe(true);
  });

  it.each([
    ['a folder that is its own parent', { parentId: 'folder-1' }],
    ['an empty name', { name: '' }],
    ['a name of spaces and marks only', { name: ' ‏ ' }],
    ['a name over the limit', { name: 'x'.repeat(FOLDER_NAME_MAX + 1) }],
    ['a description over the limit', { description: 'd'.repeat(FOLDER_DESCRIPTION_MAX + 1) }],
    ['an id that is not URL-safe', { id: 'folder 1' }],
    ['a position that is not a number', { position: '1' }],
    ['an infinite position', { position: Number.POSITIVE_INFINITY }],
    [
      'a list name over 32 characters',
      {
        githubList: { listId: 'UL_1', name: 'x'.repeat(33), isPrivate: true, lastPushedAt: null },
      },
    ],
    ['a missing parent id', { parentId: undefined }],
  ])('rejects %s', (_label, patch) => {
    expect(folderRecordSchema.safeParse({ ...folderFixture('folder-1'), ...patch }).success).toBe(
      false,
    );
  });
});

describe('folderItemRecordSchema', () => {
  it('accepts a membership and a tombstone', () => {
    const item = folderItemFixture('folder-1', 1001);
    const removed = folderItemFixture('folder-1', 1001, { deletedAt: item.updatedAt });

    expect(folderItemRecordSchema.parse(item)).toEqual(item);
    expect(folderItemRecordSchema.parse(removed)).toEqual(removed);
  });

  it('rejects a bad repository id or folder id', () => {
    expect(folderItemRecordSchema.safeParse(folderItemFixture('folder-1', 0)).success).toBe(false);
    expect(folderItemRecordSchema.safeParse(folderItemFixture('', 1)).success).toBe(false);
  });
});
