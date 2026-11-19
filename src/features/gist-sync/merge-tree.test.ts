// T8.14 (FR-18, PRD 3.7, R25): after every merge `repairTree` restores the folder tree. Moves on
// two devices that make a cycle lift the folder updated last to the top level; a folder whose
// parent was deleted on the other device moves to the top level; parallel moves that make level 5
// are lifted; both devices reach the same tree, and the repair is idempotent. Folders of one name
// under one parent merge when neither is mapped to a GitHub List, and their repositories, links
// and subfolders move to the folder that stays; a mapped twin gets " (2)" instead.
import { describe, expect, it } from 'vitest';
import { data, folder, item, link, meta } from '../../../tests/support/sync-data';
import type { Folder } from '@/shared/db/types';
import { mergeSyncData } from './merge';

const parents = (folders: readonly Folder[]) =>
  Object.fromEntries(folders.filter((f) => f.deletedAt === null).map((f) => [f.id, f.parentId]));

describe('repairTree after the merge', () => {
  it('breaks a cycle from X under Y and Y under X by lifting the folder updated last', () => {
    const a = data({ folders: [folder('x', 'X', 'y', meta(2)), folder('y', 'Y', null, meta(0))] });
    const b = data({
      folders: [folder('x', 'X', null, meta(0)), folder('y', 'Y', 'x', meta(3, 'device-b'))],
    });

    const result = mergeSyncData(a, b);

    expect(parents(result.data.folders)).toEqual({ x: 'y', y: null });
    expect(result.repairs).toEqual([{ folderId: 'y', rule: 'cycle' }]);
    expect(result.derived.folders).toEqual(['y']);
    expect(mergeSyncData(b, a).data).toEqual(result.data);
  });

  it('lifts a folder whose parent was deleted on the other device to the top level', () => {
    const a = data({
      folders: [folder('p', 'Parent', null, meta(0)), folder('c', 'Child', 'p', meta(2))],
    });
    const b = data({ folders: [folder('p', 'Parent', null, meta(1, 'device-b', true))] });

    const result = mergeSyncData(a, b);

    expect(parents(result.data.folders)).toEqual({ c: null });
    expect(result.repairs).toEqual([{ folderId: 'c', rule: 'orphan' }]);
  });

  it('lifts a folder that parallel moves put at level 5, with its subtree', () => {
    const chainA = [
      folder('l1', 'L1', null, meta(0)),
      folder('l2', 'L2', 'l1', meta(0)),
      folder('m1', 'M1', null, meta(0)),
      folder('m2', 'M2', 'm1', meta(0)),
      folder('m3', 'M3', 'm2', meta(0)),
    ];
    const a = data({ folders: [...chainA.slice(0, 4), folder('m3', 'M3', 'm2', meta(0))] });
    // Device B moves M1 (with M2 and M3) under L2, device A keeps the chain: level 5 is M3.
    const b = data({
      folders: [
        ...chainA.slice(0, 2),
        folder('m1', 'M1', 'l2', meta(2, 'device-b')),
        ...chainA.slice(3),
      ],
    });

    const result = mergeSyncData(a, b);

    expect(parents(result.data.folders)).toEqual({
      l1: null,
      l2: 'l1',
      m1: 'l2',
      m2: 'm1',
      m3: null,
    });
    expect(result.repairs).toEqual([{ folderId: 'm3', rule: 'depth' }]);
  });

  it('gives both devices the same tree, and a second merge changes nothing', () => {
    const a = data({
      folders: [folder('x', 'X', 'y', meta(2)), folder('y', 'Y', null), folder('z', 'Z', 'x')],
    });
    const b = data({
      folders: [
        folder('x', 'X'),
        folder('y', 'Y', 'z', meta(3, 'device-b')),
        folder('z', 'Z', 'x'),
      ],
    });

    const once = mergeSyncData(a, b);
    const twice = mergeSyncData(once.data, once.data);

    expect(mergeSyncData(b, a).data).toEqual(once.data);
    expect(twice.data).toEqual(once.data);
    expect(twice.repairs).toEqual([]);
  });
});

describe('folders of one name under one parent', () => {
  it('merges unmapped twins: the smallest id stays and the other moves into it', () => {
    const a = data({
      folders: [folder('f-b', 'Work', null, meta(1)), folder('sub', 'Sub', 'f-b', meta(1))],
      folderItems: [item('f-b', 7, meta(1))],
      links: [link('l1', { folderId: 'f-b' }, 'https://example.com/', meta(1))],
    });
    const b = data({ folders: [folder('f-a', 'work', null, meta(2, 'device-b'))] });

    const result = mergeSyncData(a, b);
    const live = result.data.folders.filter((f) => f.deletedAt === null);

    expect(live.map((f) => [f.id, f.parentId])).toEqual([
      ['f-a', null],
      ['sub', 'f-a'],
    ]);
    expect(
      result.data.folderItems.map((i) => [i.folderId, i.repoId, i.deletedAt === null]),
    ).toEqual([
      ['f-a', 7, true],
      ['f-b', 7, false],
    ]);
    expect(result.data.links.map((l) => [l.folderId, l.deletedAt])).toEqual([['f-a', null]]);
    expect(mergeSyncData(b, a).data).toEqual(result.data);
  });

  it('renames a twin mapped to a GitHub List instead of merging it', () => {
    const list = { listId: 'L_1', name: 'Work', isPrivate: true, lastPushedAt: null };
    const a = data({ folders: [folder('f-b', 'Work', null, meta(1), { githubList: list })] });
    const b = data({ folders: [folder('f-a', 'Work', null, meta(2, 'device-b'))] });

    const result = mergeSyncData(a, b);

    expect(result.data.folders.map((f) => [f.id, f.name, f.deletedAt])).toEqual([
      ['f-a', 'Work (2)', null],
      ['f-b', 'Work', null],
    ]);
    expect(result.repairs).toEqual([{ folderId: 'f-a', rule: 'name' }]);
  });

  it('ends a live membership whose folder was deleted', () => {
    const a = data({
      folders: [folder('f1', 'Work', null, meta(3, 'device-a', true))],
      folderItems: [item('f1', 7, meta(4, 'device-b'))],
    });

    const result = mergeSyncData(a, data({}));

    expect(result.data.folderItems.map((i) => i.deletedAt !== null)).toEqual([true]);
  });
});
