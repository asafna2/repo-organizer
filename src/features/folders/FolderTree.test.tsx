import { fireEvent, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { folderFixture } from '../../../tests/fixtures/folders';
import { plain, renderIn } from '../../../tests/support/ui';
import type { Locale } from '@/shared/i18n/locale';
import { outlineNumbers } from './folder-outline';
import { buildFolderTree } from './folder-tree';
import { FolderTree } from './FolderTree';

// T4.15, FR-18: the folder tree of the sidebar follows the WAI-ARIA tree pattern: one folder is in
// the tab order, the arrows, Home and End move from the keyboard alone, a folder with subfolders
// says whether it is open (aria-expanded), and right to left the left and right arrows swap.
// T4.07, T4.18: each folder shows its call number and its count, its subfolders included.
const TREE = buildFolderTree([
  folderFixture('research', { name: 'Research', position: 1 }),
  folderFixture('tools', { name: 'Tools', parentId: 'research' }),
  folderFixture('cli', { name: 'CLI', parentId: 'tools' }),
  folderFixture('inspiration', { name: 'Inspiration', position: 2 }),
]);
const COUNTS = new Map([
  ['research', 7],
  ['tools', 3],
  ['cli', 1],
]);

function renderTree(
  options: {
    readonly collapsed?: readonly string[];
    readonly currentId?: string | null;
    readonly locale?: Locale;
  } = {},
) {
  const onOpen = vi.fn();
  const onExpandedChange = vi.fn();
  const view = renderIn(
    options.locale ?? 'en',
    <FolderTree
      tree={TREE}
      counts={COUNTS}
      numbers={outlineNumbers(TREE)}
      currentId={options.currentId ?? null}
      collapsed={new Set(options.collapsed ?? [])}
      onExpandedChange={onExpandedChange}
      onOpen={onOpen}
    />,
  );
  return { ...view, onOpen, onExpandedChange };
}

function item(name: RegExp): HTMLElement {
  return screen.getByRole('treeitem', { name });
}

describe('FolderTree', () => {
  it('shows the folders as a tree with levels, open states, call numbers and counts', () => {
    renderTree({ collapsed: ['tools'] });
    const tree = screen.getByRole('tree', { name: 'Folders' });
    const items = within(tree).getAllByRole('treeitem');

    expect(items.map((each) => plain(each.textContent))).toEqual([
      expect.stringMatching(/^1Research7/u),
      expect.stringMatching(/^1\.1Tools3/u),
      expect.stringMatching(/^2Inspiration0/u),
    ]);
    expect(items.map((each) => each.getAttribute('aria-level'))).toEqual(['1', '2', '1']);
    expect(items.map((each) => each.getAttribute('aria-expanded'))).toEqual([
      'true',
      'false',
      null,
    ]);
    expect(plain(item(/Research/u).textContent)).toContain('7 repositories');
  });

  it('puts the current folder, and only it, in the tab order and marks it selected', () => {
    renderTree({ currentId: 'tools' });

    expect(item(/Tools/u).getAttribute('tabindex')).toBe('0');
    expect(item(/Tools/u).getAttribute('aria-selected')).toBe('true');
    expect(item(/Tools/u).getAttribute('data-state')).toBe('active');
    expect(item(/Research/u).getAttribute('tabindex')).toBe('-1');
    expect(item(/Research/u).getAttribute('aria-selected')).toBe('false');
  });

  it('starts the tab order at the first folder when none is current', () => {
    renderTree();

    expect(item(/Research/u).getAttribute('tabindex')).toBe('0');
  });

  it('moves the focus with the arrows, Home and End', () => {
    renderTree();
    item(/Research/u).focus();

    fireEvent.keyDown(item(/Research/u), { key: 'ArrowDown' });
    expect(document.activeElement).toBe(item(/Tools/u));
    expect(item(/Tools/u).getAttribute('tabindex')).toBe('0');
    fireEvent.keyDown(item(/Tools/u), { key: 'End' });
    expect(document.activeElement).toBe(item(/Inspiration/u));
    fireEvent.keyDown(item(/Inspiration/u), { key: 'Home' });
    expect(document.activeElement).toBe(item(/Research/u));
    fireEvent.keyDown(item(/Research/u), { key: 'ArrowRight' });
    expect(document.activeElement).toBe(item(/Tools/u));
    fireEvent.keyDown(item(/Tools/u), { key: 'ArrowRight' });
    expect(document.activeElement).toBe(item(/CLI/u));
    fireEvent.keyDown(item(/CLI/u), { key: 'ArrowLeft' });
    expect(document.activeElement).toBe(item(/Tools/u));
  });

  it('opens and closes folders from the keyboard', () => {
    const { onExpandedChange } = renderTree({ collapsed: ['research'] });
    item(/Research/u).focus();

    fireEvent.keyDown(item(/Research/u), { key: 'ArrowRight' });
    expect(onExpandedChange).toHaveBeenLastCalledWith('research', true);
    expect(screen.queryByRole('treeitem', { name: /Tools/u })).toBeNull();
  });

  it('closes an open folder with the left arrow', () => {
    const { onExpandedChange } = renderTree();
    item(/Tools/u).focus();

    fireEvent.keyDown(item(/Tools/u), { key: 'ArrowLeft' });
    expect(onExpandedChange).toHaveBeenLastCalledWith('tools', false);
  });

  it('swaps the left and right arrows in Hebrew', () => {
    const { onExpandedChange } = renderTree({ collapsed: ['research'], locale: 'he' });
    const research = screen.getAllByRole('treeitem')[0];
    research?.focus();

    fireEvent.keyDown(research ?? document.body, { key: 'ArrowLeft' });
    expect(onExpandedChange).toHaveBeenLastCalledWith('research', true);
    fireEvent.keyDown(research ?? document.body, { key: 'ArrowRight' });
    expect(onExpandedChange).toHaveBeenCalledTimes(1);
  });

  it('opens a folder with Enter, Space or a click', () => {
    const { onOpen } = renderTree();
    item(/Tools/u).focus();

    fireEvent.keyDown(item(/Tools/u), { key: 'Enter' });
    expect(onOpen).toHaveBeenLastCalledWith('tools');
    fireEvent.keyDown(item(/CLI/u), { key: ' ' });
    expect(onOpen).toHaveBeenLastCalledWith('cli');
    fireEvent.click(item(/Inspiration/u));
    expect(onOpen).toHaveBeenLastCalledWith('inspiration');
  });

  it('opens and closes a folder with its chevron without opening the folder', () => {
    const { container, onOpen, onExpandedChange } = renderTree();
    const toggle = container.querySelector('[data-tree-toggle="research"]');

    fireEvent.click(toggle ?? document.body);
    expect(onExpandedChange).toHaveBeenLastCalledWith('research', false);
    expect(onOpen).not.toHaveBeenCalled();
  });
});
