import { describe, expect, it } from 'vitest';
import { folderFixture } from '../../../tests/fixtures/folders';
import type { Folder } from '@/shared/db/types';
import { placeFolder, planLift } from './folder-order';
import { buildFolderTree, type FolderTree } from './folder-tree';

function nodeOf(tree: FolderTree, id: string) {
  const node = tree.byId.get(id);
  if (node === undefined) {
    throw new Error(`no node ${id}`);
  }
  return node;
}

const placed = (folders: readonly Folder[]) =>
  folders.map((folder) => [folder.id, folder.parentId, folder.position]);

describe('planLift (D42)', () => {
  it('puts the lifted subfolders after the last sibling when the deleted folder was last', () => {
    const tree = buildFolderTree([
      folderFixture('a', { position: 1024 }),
      folderFixture('b', { position: 2048 }),
      folderFixture('b1', { parentId: 'b', position: 1024 }),
      folderFixture('b2', { parentId: 'b', position: 2048 }),
    ]);

    expect(placed(planLift(tree, nodeOf(tree, 'b')))).toEqual([
      ['b1', null, 2048],
      ['b2', null, 3072],
    ]);
  });

  it('numbers the subfolders from the start when the deleted folder had no siblings', () => {
    const tree = buildFolderTree([
      folderFixture('p'),
      folderFixture('c', { parentId: 'p', position: 9000 }),
    ]);

    expect(placed(planLift(tree, nodeOf(tree, 'p')))).toEqual([['c', null, 1024]]);
  });

  it('renumbers the siblings when there is no room for the subfolders in its place', () => {
    const tree = buildFolderTree([
      folderFixture('a', { position: 1024 }),
      folderFixture('x', { position: 1024.00000005 }),
      folderFixture('b', { position: 1024.0000001 }),
      folderFixture('x1', { parentId: 'x' }),
    ]);

    expect(placed(planLift(tree, nodeOf(tree, 'x')))).toEqual([
      ['x1', null, 2048],
      ['b', null, 3072],
    ]);
  });
});

describe('placeFolder', () => {
  const ordered = [folderFixture('a', { position: 1024 }), folderFixture('b', { position: 2048 })];

  it('places nothing for an unknown folder or a folder already at its place', () => {
    expect(placeFolder(ordered, 'missing', 0, true)).toEqual([]);
    expect(placeFolder(ordered, 'b', undefined, false)).toEqual([]);
  });

  it('places a folder that changes parent at the end of its new siblings', () => {
    expect(placeFolder(ordered, 'b', undefined, true)).toEqual([{ id: 'b', position: 2048 }]);
  });
});
