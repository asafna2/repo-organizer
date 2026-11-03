import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { storedRepo } from '../../../tests/fixtures/corpus';
import { folderFixture, folderItemFixture } from '../../../tests/fixtures/folders';
import { plain, renderIn } from '../../../tests/support/ui';
import { LibraryServicesProvider, STORED_GITHUB } from '@/features/dashboard-ui/library-services';
import { createUserStores } from '@/features/dashboard-ui/user-stores';
import { DEFAULT_FILTERS, type RepoFilters } from '@/features/search/filters';
import { buildRepoViews, indexUserData } from '@/features/search/repo-view';
import { getDb } from '@/shared/db/db';
import type { Folder, FolderItem } from '@/shared/db/types';
import { en } from '@/shared/i18n/en';
import { FolderInfoProvider, folderInfoOf } from './folder-context';
import { FolderSidebar } from './FolderSidebar';

// T4.07: the sidebar's views and folders. "Unsorted" counts the repositories with no tag and no
// folder from every source (FR-07); each folder counts its repositories with those of its
// subfolders, each once (D43), and never a removed one; a new top-level folder is made in place.
const FOLDERS: readonly Folder[] = [
  folderFixture('research', { name: 'Research', position: 1 }),
  folderFixture('papers', { name: 'Papers', parentId: 'research' }),
  folderFixture('tools', { name: 'Tools', parentId: 'research', position: 2048 }),
  folderFixture('inspiration', { name: 'Inspiration', position: 2 }),
];
const ITEMS: readonly FolderItem[] = [
  folderItemFixture('research', 1),
  folderItemFixture('papers', 1),
  folderItemFixture('tools', 2),
  folderItemFixture('papers', 3),
];
const REPOS = [
  storedRepo(1),
  storedRepo(2),
  storedRepo(3, { status: 'gone', goneAt: '2026-11-01T00:00:00Z' }),
  storedRepo(4),
  storedRepo(5, { sources: { starred: false, owned: true } }),
];

function renderSidebar(
  options: {
    readonly filters?: RepoFilters;
    readonly current?: string;
    readonly ready?: boolean;
    readonly failed?: boolean;
  } = {},
) {
  const data = indexUserData({ folders: FOLDERS, folderItems: ITEMS });
  const handlers = { onOpenFolder: vi.fn(), onShowUnsorted: vi.fn(), onSelectOwner: vi.fn() };
  const services = {
    stores: createUserStores(getDb()),
    vocabulary: [],
    canWriteStars: false,
    github: STORED_GITHUB,
  };
  renderIn(
    'en',
    <LibraryServicesProvider value={services}>
      <FolderInfoProvider
        value={folderInfoOf(data.folderTree, options.ready ?? true, options.failed ?? false)}
      >
        <FolderSidebar
          views={buildRepoViews(REPOS, data)}
          currentFolderId={options.current ?? null}
          filters={options.filters ?? DEFAULT_FILTERS}
          {...handlers}
        />
      </FolderInfoProvider>
    </LibraryServicesProvider>,
  );
  return handlers;
}

beforeEach(async () => {
  await getDb().folders.clear();
});

describe('FolderSidebar', () => {
  it('counts the unsorted repositories of every source and shows that view', () => {
    const { onShowUnsorted } = renderSidebar();
    const unsorted = screen.getByRole('button', { name: /Unsorted/u });

    expect(plain(unsorted.textContent)).toBe('Unsorted2');
    expect(unsorted.getAttribute('aria-pressed')).toBe('false');
    fireEvent.click(unsorted);
    expect(onShowUnsorted).toHaveBeenCalledTimes(1);
  });

  // Phase 4 review L3: before the first read of the user data every repository looks unsorted,
  // and after a failed read the count is unknown: no number shows then.
  it('shows no unsorted count before the user data is read', () => {
    renderSidebar({ ready: false });
    expect(plain(screen.getByRole('button', { name: /Unsorted/u }).textContent)).toBe('Unsorted');
  });

  it('shows no unsorted count when the read of the user data failed', () => {
    renderSidebar({ failed: true });
    expect(plain(screen.getByRole('button', { name: /Unsorted/u }).textContent)).toBe('Unsorted');
  });

  it('marks the unsorted view while it is shown', () => {
    renderSidebar({ filters: { ...DEFAULT_FILTERS, unsorted: true } });

    const unsorted = screen.getByRole('button', { name: /Unsorted/u });
    expect(unsorted.getAttribute('aria-pressed')).toBe('true');
    expect(unsorted.getAttribute('data-state')).toBe('active');
  });

  it('counts each folder with its subfolders, each repository once and no removed one', () => {
    renderSidebar();
    const tree = screen.getByRole('tree', { name: en['folders.tree'] });
    const rows = within(tree)
      .getAllByRole('treeitem')
      .map((item) => plain(item.textContent));

    // The call number, the name, the visible count and the count read aloud.
    expect(rows).toEqual([
      '1Research22 repositories',
      '1.1Papers11 repository',
      '1.2Tools11 repository',
      '2Inspiration00 repositories',
    ]);
  });

  it('opens a folder from the tree, and marks the current one', () => {
    const { onOpenFolder } = renderSidebar({ current: 'papers' });

    expect(screen.getByRole('treeitem', { name: /Papers/u }).getAttribute('aria-selected')).toBe(
      'true',
    );
    fireEvent.click(screen.getByRole('treeitem', { name: /Tools/u }));
    expect(onOpenFolder).toHaveBeenCalledWith('tools');
  });

  it('makes a new top-level folder, and refuses a name its siblings have', async () => {
    renderSidebar();
    fireEvent.click(screen.getByRole('button', { name: en['folders.new'] }));
    const name = screen.getByRole('textbox', { name: en['folders.new.name'] });
    fireEvent.change(name, { target: { value: '  Reading list ' } });
    fireEvent.submit(name);

    await waitFor(async () => {
      expect((await getDb().folders.toArray()).map((folder) => folder.name)).toEqual([
        'Reading list',
      ]);
    });
    expect(screen.queryByRole('textbox', { name: en['folders.new.name'] })).toBeNull();
    expect(screen.getAllByRole('status').map((status) => plain(status.textContent))).toContain(
      'Folder Reading list created.',
    );

    fireEvent.click(screen.getByRole('button', { name: en['folders.new'] }));
    const again = screen.getByRole('textbox', { name: en['folders.new.name'] });
    fireEvent.change(again, { target: { value: 'reading LIST' } });
    fireEvent.submit(again);
    expect(plain((await screen.findByRole('alert')).textContent)).toBe(
      'A folder named Reading list is already in this place.',
    );
    fireEvent.keyDown(again, { key: 'Escape' });
    expect(screen.queryByRole('textbox', { name: en['folders.new.name'] })).toBeNull();
  });
});

describe('FolderSidebar without folders', () => {
  it('says there are no folders yet', () => {
    renderIn(
      'en',
      <FolderSidebar
        views={[]}
        currentFolderId={null}
        filters={DEFAULT_FILTERS}
        onOpenFolder={vi.fn()}
        onShowUnsorted={vi.fn()}
        onSelectOwner={vi.fn()}
      />,
    );

    expect(screen.getByText(en['folders.none'])).toBeDefined();
    expect(screen.queryByRole('tree')).toBeNull();
  });
});
