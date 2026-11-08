import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { storedRepo } from '../../../tests/fixtures/corpus';
import { folderFixture } from '../../../tests/fixtures/folders';
import { renderIn, stubElementWidth } from '../../../tests/support/ui';
import { createRepoStore } from '@/features/corpus/repo-store';
import type { SyncStatusState } from '@/features/corpus/use-sync-status';
import { LibraryRoute } from '@/features/dashboard-ui/LibraryRoute';
import { createUserStores } from '@/features/dashboard-ui/user-stores';
import { getDb } from '@/shared/db/db';
import { en } from '@/shared/i18n/en';
import { isLive } from '@/shared/sync-meta/sync-meta';
import { FolderInfoProvider, folderInfoOf } from './folder-context';
import { buildFolderTree } from './folder-tree';
import { FolderTreePicker } from './FolderTreePicker';

// T4.15, FR-18: the folder picker of the details pane and the triage queue is a tree too: a
// multi-select WAI-ARIA tree whose folders are checked when the repository is in them. Space,
// Enter or a click puts the repository in a folder or takes it out; the arrows move and open or
// close folders, as in the sidebar.
const TREE = buildFolderTree([
  folderFixture('research', { name: 'Research', position: 1 }),
  folderFixture('papers', { name: 'Papers', parentId: 'research' }),
  folderFixture('inspiration', { name: 'Inspiration', position: 2 }),
]);

function renderPicker(checked: readonly string[] = []) {
  const onToggle = vi.fn();
  renderIn(
    'en',
    <FolderInfoProvider value={folderInfoOf(TREE)}>
      <FolderTreePicker
        label="Folders of example-org/atlas"
        checked={checked}
        onToggle={onToggle}
      />
    </FolderInfoProvider>,
  );
  return onToggle;
}

describe('FolderTreePicker', () => {
  it('is a multi-select tree whose folders say whether the repository is in them', () => {
    renderPicker(['papers']);
    const tree = screen.getByRole('tree', { name: 'Folders of example-org/atlas' });

    expect(tree.getAttribute('aria-multiselectable')).toBe('true');
    expect(
      within(tree)
        .getAllByRole('treeitem')
        .map((item) => [item.getAttribute('aria-level'), item.getAttribute('aria-checked')]),
    ).toEqual([
      ['1', 'false'],
      ['2', 'true'],
      ['1', 'false'],
    ]);
  });

  it('checks and unchecks folders with Space, Enter or a click', () => {
    const onToggle = renderPicker(['papers']);
    const research = screen.getByRole('treeitem', { name: /Research/u });
    research.focus();

    fireEvent.keyDown(research, { key: ' ' });
    expect(onToggle).toHaveBeenLastCalledWith('research', true);
    fireEvent.keyDown(research, { key: 'ArrowDown' });
    const papers = screen.getByRole('treeitem', { name: /Papers/u });
    expect(document.activeElement).toBe(papers);
    fireEvent.keyDown(papers, { key: 'Enter' });
    expect(onToggle).toHaveBeenLastCalledWith('papers', false);
    fireEvent.click(screen.getByRole('treeitem', { name: /Inspiration/u }));
    expect(onToggle).toHaveBeenLastCalledWith('inspiration', true);
  });

  it('closes and opens a folder from the keyboard', () => {
    renderPicker();
    const research = screen.getByRole('treeitem', { name: /Research/u });
    research.focus();

    fireEvent.keyDown(research, { key: 'ArrowLeft' });
    expect(research.getAttribute('aria-expanded')).toBe('false');
    expect(screen.queryByRole('treeitem', { name: /Papers/u })).toBeNull();
    fireEvent.keyDown(research, { key: 'ArrowRight' });
    expect(screen.getByRole('treeitem', { name: /Papers/u })).toBeDefined();
  });
});

describe('the folders of the details pane', () => {
  const idleSync: SyncStatusState = {
    progress: null,
    status: null,
    error: null,
    authFailed: false,
    start: vi.fn(),
    cancel: vi.fn(),
  };

  beforeEach(async () => {
    stubElementWidth(1000);
    vi.stubGlobal('scrollTo', vi.fn());
    const db = getDb();
    await Promise.all([db.repos, db.folders, db.folderItems].map((table) => table.clear()));
    await createRepoStore(db).putMany([storedRepo(1, { fullName: 'example-org/atlas' })]);
  });

  it('puts the open repository in a folder and takes it out again', async () => {
    const created = await createUserStores(getDb()).folders.create({ name: 'Research' });
    const research = created.success ? created.data.id : '';
    window.history.replaceState(null, '', '#/');
    renderIn(
      'en',
      <LibraryRoute
        listMode="cards"
        onListModeChange={vi.fn()}
        sync={idleSync}
        now={Date.parse('2026-11-03T10:00:00Z')}
        onNavigate={vi.fn()}
      />,
    );
    fireEvent.click(
      await screen.findByRole('button', { name: /details of .?example-org\/atlas/u }),
    );
    const details = await screen.findByRole('complementary', { name: en['details.label'] });
    const section = within(details).getByRole('region', { name: en['details.folders'] });
    const item = await within(section).findByRole('treeitem', { name: /Research/u });

    fireEvent.click(item);
    await waitFor(async () => {
      expect((await getDb().folderItems.toArray()).filter(isLive)).toEqual([
        expect.objectContaining({ folderId: research, repoId: 1 }),
      ]);
    });
    await waitFor(() => {
      expect(
        within(section)
          .getByRole('treeitem', { name: /Research/u })
          .getAttribute('aria-checked'),
      ).toBe('true');
    });

    fireEvent.click(within(section).getByRole('treeitem', { name: /Research/u }));
    await waitFor(async () => {
      expect((await getDb().folderItems.toArray()).filter(isLive)).toEqual([]);
    });
  });
});
