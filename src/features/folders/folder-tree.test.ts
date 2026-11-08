import { describe, expect, it } from 'vitest';
import { deepFreeze } from '../../../tests/fixtures/corpus';
import { folderChain, folderFixture } from '../../../tests/fixtures/folders';
import type { Folder } from '@/shared/db/types';
import {
  MAX_FOLDER_DEPTH,
  buildFolderTree,
  canAddSubfolder,
  checkMove,
  compareFolders,
  findTreeIssue,
  flattenTree,
  folderPath,
  moveTargets,
  repairTree,
  subtreeHeight,
  subtreeIds,
  type FolderNode,
  type FolderTree,
} from './folder-tree';

const DELETED = { deletedAt: '2026-11-02T10:00:00.000Z', updatedAt: '2026-11-02T10:00:00.000Z' };

// b (1024) and a (2048) at the top; a holds a1 (with a1x) and a2; a tombstone `gone`.
const FOLDERS: readonly Folder[] = deepFreeze([
  folderFixture('a', { position: 2048, name: 'Alpha' }),
  folderFixture('a2', { parentId: 'a', position: 2048 }),
  folderFixture('a1', { parentId: 'a', position: 1024 }),
  folderFixture('a1x', { parentId: 'a1' }),
  folderFixture('b', { position: 1024 }),
  folderFixture('gone', { ...DELETED }),
]);

function nodeOf(tree: FolderTree, id: string): FolderNode {
  const node = tree.byId.get(id);
  if (node === undefined) {
    throw new Error(`no node ${id}`);
  }
  return node;
}

const idsOf = (nodes: readonly FolderNode[]) => nodes.map((node) => node.folder.id);

function sortedById(folders: readonly Folder[]): readonly Folder[] {
  return folders.toSorted((x, y) => (x.id < y.id ? -1 : 1));
}

describe('folder-tree: building the tree (FR-18)', () => {
  it('orders siblings by position and then id, with each depth and ancestor path', () => {
    const tree = buildFolderTree(FOLDERS);

    expect(idsOf(tree.roots)).toEqual(['b', 'a']);
    expect(idsOf(nodeOf(tree, 'a').children)).toEqual(['a1', 'a2']);
    expect(nodeOf(tree, 'a1x')).toMatchObject({ depth: 3, ancestorIds: ['a', 'a1'] });
    expect(nodeOf(tree, 'b')).toMatchObject({ depth: 1, ancestorIds: [] });
    expect(idsOf(flattenTree(tree))).toEqual(['b', 'a', 'a1', 'a1x', 'a2']);
    expect(compareFolders(folderFixture('x'), folderFixture('y'))).toBeLessThan(0);
  });

  it('leaves tombstones out, and shows the live child of a deleted folder at the top level', () => {
    const tree = buildFolderTree([...FOLDERS, folderFixture('stray', { parentId: 'gone' })]);

    expect(tree.byId.has('gone')).toBe(false);
    expect(nodeOf(tree, 'stray')).toMatchObject({ depth: 1, ancestorIds: [] });
    expect(tree.byId.size).toBe(6);
  });

  it('gives the subtree, its height and the path from the top level', () => {
    const tree = buildFolderTree(FOLDERS);

    expect(subtreeIds(nodeOf(tree, 'a'))).toEqual(['a', 'a1', 'a1x', 'a2']);
    expect(subtreeHeight(nodeOf(tree, 'a'))).toBe(3);
    expect(subtreeHeight(nodeOf(tree, 'b'))).toBe(1);
    expect(folderPath(tree, 'a1x').map((folder) => folder.id)).toEqual(['a', 'a1', 'a1x']);
    expect(folderPath(tree, 'missing')).toEqual([]);
  });
});

describe('folder-tree: new subfolders and moves (D41, PRD 3.3)', () => {
  const chainTree = () =>
    buildFolderTree([...folderChain(MAX_FOLDER_DEPTH), folderFixture('solo')]);

  it('allows a subfolder below level 4 only', () => {
    const chain = chainTree();

    expect(canAddSubfolder(chain, null)).toBe(true);
    expect(canAddSubfolder(chain, 'chain-3')).toBe(true);
    expect(canAddSubfolder(chain, 'chain-4')).toBe(false);
    expect(canAddSubfolder(chain, 'missing')).toBe(false);
  });

  it('refuses a move into the folder itself or one of its descendants', () => {
    const chain = chainTree();

    expect(checkMove(chain, 'chain-2', 'chain-2')).toBe('into-itself');
    expect(checkMove(chain, 'chain-2', 'chain-4')).toBe('into-itself');
    expect(checkMove(chain, 'missing', null)).toBe('not-found');
    expect(checkMove(chain, 'solo', 'missing')).toBe('parent-not-found');
  });

  it('refuses a move that would put any folder of the subtree below level 4', () => {
    const chain = chainTree();

    expect(checkMove(chain, 'solo', 'chain-3')).toBe('ok');
    expect(checkMove(chain, 'solo', 'chain-4')).toBe('too-deep');
    expect(checkMove(chain, 'chain-2', 'solo')).toBe('ok');
    expect(checkMove(chain, 'chain-1', 'solo')).toBe('too-deep');
    expect(checkMove(chain, 'chain-2', null)).toBe('ok');
  });

  it('offers only valid targets, the top level first', () => {
    const chain = chainTree();

    expect(moveTargets(chain, 'chain-3')).toEqual([null, 'chain-1', 'chain-2', 'solo']);
    expect(moveTargets(chain, 'solo')).toEqual([null, 'chain-1', 'chain-2', 'chain-3']);
    expect(moveTargets(chain, 'missing')).toEqual([]);
  });
});

describe('folder-tree: checking a tree', () => {
  it('accepts a valid tree, and the same name under different parents', () => {
    const tree = [...FOLDERS, folderFixture('b-docs', { parentId: 'b', name: 'Docs' })];

    expect(findTreeIssue(tree)).toBeNull();
    expect(findTreeIssue([...tree, folderFixture('a-docs', { parentId: 'a', name: 'docs' })])).toBe(
      null,
    );
  });

  it('rejects two siblings whose names match after trim, NFC and case folding', () => {
    const twins = [
      folderFixture('one', { name: 'Café' }),
      folderFixture('two', { name: '  CAFÉ ' }),
    ];

    expect(findTreeIssue(twins)).toEqual({ kind: 'duplicate-name', folderId: 'two' });
  });

  it('rejects a cycle, a folder that is its own parent and a level 5 folder', () => {
    const cycle = [
      folderFixture('x', { parentId: 'y' }),
      folderFixture('y', { parentId: 'x' }),
      folderFixture('top'),
    ];

    expect(findTreeIssue(cycle)).toEqual({ kind: 'cycle', folderId: 'x' });
    expect(findTreeIssue([folderFixture('self', { parentId: 'self' })])).toMatchObject({
      kind: 'cycle',
    });
    expect(findTreeIssue(folderChain(MAX_FOLDER_DEPTH))).toBeNull();
    expect(findTreeIssue(folderChain(MAX_FOLDER_DEPTH + 1))).toEqual({
      kind: 'too-deep',
      folderId: 'chain-5',
    });
  });

  it('rejects a live folder whose parent is missing or deleted; tombstones are not checked', () => {
    expect(findTreeIssue([folderFixture('lost', { parentId: 'nowhere' })])).toEqual({
      kind: 'missing-parent',
      folderId: 'lost',
    });
    expect(findTreeIssue([...FOLDERS, folderFixture('c', { parentId: 'gone' })])).toEqual({
      kind: 'missing-parent',
      folderId: 'c',
    });
    const deadTwin = folderFixture('q', { name: 'same', ...DELETED });
    expect(findTreeIssue([folderFixture('p', { name: 'Same' }), deadTwin])).toBeNull();
    expect(findTreeIssue([folderFixture('d', { parentId: 'nowhere', ...DELETED })])).toBeNull();
  });
});

describe('folder-tree: repairTree (PRD 3.7, R25)', () => {
  it('changes nothing in a valid tree and returns the same records', () => {
    const repaired = repairTree(FOLDERS);

    expect(repaired.repairs).toEqual([]);
    expect(repaired.changed).toEqual([]);
    repaired.folders.forEach((folder, index) => {
      expect(folder).toBe(FOLDERS[index]);
    });
  });

  it('moves a folder whose parent is missing or deleted to the top level', () => {
    const repaired = repairTree([
      ...FOLDERS,
      folderFixture('c', { parentId: 'gone' }),
      folderFixture('d', { parentId: 'nowhere' }),
    ]);

    expect(repaired.repairs).toEqual([
      { folderId: 'c', rule: 'orphan' },
      { folderId: 'd', rule: 'orphan' },
    ]);
    expect(repaired.changed.map((folder) => [folder.id, folder.parentId])).toEqual([
      ['c', null],
      ['d', null],
    ]);
  });

  it('breaks a cycle by moving its most recently updated folder to the top level', () => {
    const x = folderFixture('x', { parentId: 'y', updatedAt: '2026-11-02T10:00:00.000Z' });
    const y = folderFixture('y', { parentId: 'x', updatedAt: '2026-11-02T10:00:00.001Z' });

    expect(repairTree([x, y]).changed).toEqual([{ ...y, parentId: null }]);
    const tie = folderFixture('x', { parentId: 'y', updatedAt: y.updatedAt, deviceId: 'device-z' });
    expect(repairTree([tie, y]).changed).toEqual([{ ...tie, parentId: null }]);
  });

  it('moves a level 5 folder with its subtree to the top level, as often as needed', () => {
    const six = repairTree(folderChain(6));

    expect(six.repairs).toEqual([{ folderId: 'chain-5', rule: 'depth' }]);
    expect(buildFolderTree(six.folders).byId.get('chain-6')?.depth).toBe(2);

    const nine = repairTree(folderChain(9));
    expect(nine.repairs).toEqual([
      { folderId: 'chain-5', rule: 'depth' },
      { folderId: 'chain-9', rule: 'depth' },
    ]);
    expect(findTreeIssue(nine.folders)).toBeNull();
  });

  it('renames a folder that a repair puts next to a sibling of the same name', () => {
    const repaired = repairTree([
      folderFixture('docs', { name: 'Docs' }),
      folderFixture('old', { ...DELETED }),
      folderFixture('moved', { parentId: 'old', name: 'docs' }),
    ]);

    expect(repaired.changed).toEqual([
      expect.objectContaining({ id: 'moved', parentId: null, name: 'docs (2)' }),
    ]);
    expect(repaired.repairs).toEqual([
      { folderId: 'moved', rule: 'orphan' },
      { folderId: 'moved', rule: 'name' },
    ]);
  });

  it('renames the newer of two siblings that already share a name', () => {
    const older = folderFixture('t1', { name: 'Tools', updatedAt: '2026-11-01T10:00:00.000Z' });
    const newer = folderFixture('t2', { name: 'tools', updatedAt: '2026-11-02T10:00:00.000Z' });

    expect(repairTree([newer, older]).changed).toEqual([{ ...newer, name: 'tools (2)' }]);
  });

  it('is deterministic, idempotent and never changes its input', () => {
    const messy = deepFreeze([
      ...folderChain(7),
      folderFixture('x', { parentId: 'y', updatedAt: '2026-11-02T10:00:00.000Z' }),
      folderFixture('y', { parentId: 'x' }),
      folderFixture('orphan', { parentId: 'nowhere', name: 'chain-1' }),
      folderFixture('dead', { parentId: 'nowhere', ...DELETED }),
    ]);

    const first = repairTree(messy);
    const shuffled = repairTree(messy.toReversed());

    expect(sortedById(shuffled.folders)).toEqual(sortedById(first.folders));
    expect(shuffled.repairs).toEqual(first.repairs);
    expect(findTreeIssue(first.folders)).toBeNull();
    expect(repairTree(first.folders).repairs).toEqual([]);
    expect(first.folders.find((folder) => folder.id === 'dead')).toBe(messy.at(-1));
  });
});
