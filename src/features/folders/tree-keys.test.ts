import { describe, expect, it } from 'vitest';
import { folderFixture } from '../../../tests/fixtures/folders';
import { buildFolderTree } from './folder-tree';
import { visibleNodes } from './folder-outline';
import { treeKeyAction, type TreeKeyContext } from './tree-keys';

// T4.15: the WAI-ARIA tree keys. Up and Down move between the visible folders, Home and End go
// to the first and the last; the "inward" arrow opens a closed folder or enters an open one, and
// the "outward" arrow closes an open folder or goes to its parent. Right to left, the left and
// right arrows swap. Enter and Space activate the folder.
const TREE = buildFolderTree([
  folderFixture('research', { position: 1 }),
  folderFixture('tools', { parentId: 'research' }),
  folderFixture('cli', { parentId: 'tools' }),
  folderFixture('inspiration', { position: 2 }),
]);

function context(collapsed: readonly string[] = [], rtl = false): TreeKeyContext {
  const closed = new Set(collapsed);
  return { visible: visibleNodes(TREE, closed), collapsed: closed, rtl };
}

describe('treeKeyAction', () => {
  it('moves down and up through the visible folders, and stops at the ends', () => {
    expect(treeKeyAction('ArrowDown', 'research', context())).toEqual({
      kind: 'focus',
      id: 'tools',
    });
    expect(treeKeyAction('ArrowDown', 'research', context(['research']))).toEqual({
      kind: 'focus',
      id: 'inspiration',
    });
    expect(treeKeyAction('ArrowUp', 'inspiration', context())).toEqual({
      kind: 'focus',
      id: 'cli',
    });
    expect(treeKeyAction('ArrowUp', 'research', context())).toBeNull();
    expect(treeKeyAction('ArrowDown', 'inspiration', context())).toBeNull();
  });

  it('goes to the first and the last visible folder with Home and End', () => {
    expect(treeKeyAction('Home', 'cli', context())).toEqual({ kind: 'focus', id: 'research' });
    expect(treeKeyAction('End', 'research', context())).toEqual({
      kind: 'focus',
      id: 'inspiration',
    });
  });

  it('opens a closed folder, then enters it, with the right arrow left to right', () => {
    expect(treeKeyAction('ArrowRight', 'research', context(['research']))).toEqual({
      kind: 'expand',
      id: 'research',
    });
    expect(treeKeyAction('ArrowRight', 'research', context())).toEqual({
      kind: 'focus',
      id: 'tools',
    });
    expect(treeKeyAction('ArrowRight', 'cli', context())).toBeNull();
  });

  it('closes an open folder, then goes to the parent, with the left arrow left to right', () => {
    expect(treeKeyAction('ArrowLeft', 'tools', context())).toEqual({
      kind: 'collapse',
      id: 'tools',
    });
    expect(treeKeyAction('ArrowLeft', 'cli', context())).toEqual({ kind: 'focus', id: 'tools' });
    expect(treeKeyAction('ArrowLeft', 'inspiration', context())).toBeNull();
  });

  it('swaps the left and right arrows right to left', () => {
    expect(treeKeyAction('ArrowLeft', 'research', context(['research'], true))).toEqual({
      kind: 'expand',
      id: 'research',
    });
    expect(treeKeyAction('ArrowLeft', 'research', context([], true))).toEqual({
      kind: 'focus',
      id: 'tools',
    });
    expect(treeKeyAction('ArrowRight', 'tools', context([], true))).toEqual({
      kind: 'collapse',
      id: 'tools',
    });
    expect(treeKeyAction('ArrowRight', 'cli', context([], true))).toEqual({
      kind: 'focus',
      id: 'tools',
    });
  });

  it('activates the folder with Enter and Space, and ignores other keys', () => {
    expect(treeKeyAction('Enter', 'tools', context())).toEqual({ kind: 'activate', id: 'tools' });
    expect(treeKeyAction(' ', 'tools', context())).toEqual({ kind: 'activate', id: 'tools' });
    expect(treeKeyAction('a', 'tools', context())).toBeNull();
    expect(treeKeyAction('ArrowDown', 'missing', context())).toBeNull();
  });
});
