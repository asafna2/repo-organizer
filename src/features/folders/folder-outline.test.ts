import { describe, expect, it } from 'vitest';
import { folderFixture } from '../../../tests/fixtures/folders';
import { buildFolderTree } from './folder-tree';
import { outlineNumbers, visibleNodes } from './folder-outline';

// The call numbers of the sidebar and the cards (Main.dc.html): an outline of the tree in display
// order, "1", "1.1", "1.2", "2"; and the nodes the tree shows when some folders are collapsed.
const TREE = buildFolderTree([
  folderFixture('research', { position: 1 }),
  folderFixture('papers', { parentId: 'research', position: 2 }),
  folderFixture('tools', { parentId: 'research', position: 1 }),
  folderFixture('cli', { parentId: 'tools' }),
  folderFixture('inspiration', { position: 2 }),
]);

describe('outlineNumbers', () => {
  it('numbers the folders by their place in the tree', () => {
    expect([...outlineNumbers(TREE)]).toEqual([
      ['research', '1'],
      ['tools', '1.1'],
      ['cli', '1.1.1'],
      ['papers', '1.2'],
      ['inspiration', '2'],
    ]);
  });

  it('gives nothing for an empty tree', () => {
    expect(outlineNumbers(buildFolderTree([])).size).toBe(0);
  });
});

describe('visibleNodes', () => {
  it('shows every folder in display order when nothing is collapsed', () => {
    expect(visibleNodes(TREE, new Set()).map((node) => node.folder.id)).toEqual([
      'research',
      'tools',
      'cli',
      'papers',
      'inspiration',
    ]);
  });

  it('hides the whole subtree of a collapsed folder, and only that', () => {
    expect(visibleNodes(TREE, new Set(['tools'])).map((node) => node.folder.id)).toEqual([
      'research',
      'tools',
      'papers',
      'inspiration',
    ]);
    expect(visibleNodes(TREE, new Set(['research'])).map((node) => node.folder.id)).toEqual([
      'research',
      'inspiration',
    ]);
  });

  it('ignores collapsed ids that are not folders', () => {
    expect(visibleNodes(TREE, new Set(['gone'])).length).toBe(5);
  });
});
