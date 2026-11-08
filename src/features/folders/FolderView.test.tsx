import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { storedRepo } from '../../../tests/fixtures/corpus';
import { plain, renderIn, stubElementWidth } from '../../../tests/support/ui';
import { createRepoStore } from '@/features/corpus/repo-store';
import type { SyncStatusState } from '@/features/corpus/use-sync-status';
import { LibraryRoute } from '@/features/dashboard-ui/LibraryRoute';
import { createUserStores } from '@/features/dashboard-ui/user-stores';
import { getDb } from '@/shared/db/db';
import { en } from '@/shared/i18n/en';

// T4.07: `#/folders/:id` shows the folder's repositories and those of its subfolders (D43), with
// its name, its count and search inside the folder; the sidebar tree marks it and opens the
// others. A folder that no longer exists says so. The unsorted view of the sidebar is the
// library with the unsorted filter (FR-07).
const NOW = Date.parse('2026-11-03T10:00:00Z');

const idleSync: SyncStatusState = {
  progress: null,
  status: null,
  error: null,
  authFailed: false,
  start: vi.fn(),
  cancel: vi.fn(),
};

function renderLibrary(hash: string) {
  window.history.replaceState(null, '', hash);
  return renderIn(
    'en',
    <LibraryRoute
      listMode="cards"
      onListModeChange={vi.fn()}
      sync={idleSync}
      now={NOW}
      onNavigate={vi.fn()}
    />,
  );
}

function grid(): HTMLElement {
  return screen.getByRole('list', { name: en['grid.label'] });
}

async function shownNames(): Promise<readonly string[]> {
  await screen.findByRole('list', { name: en['grid.label'] });
  return within(grid())
    .getAllByRole('heading')
    .map((heading) => plain(heading.textContent));
}

async function seedFolders(): Promise<{ readonly research: string; readonly papers: string }> {
  const stores = createUserStores(getDb());
  const research = await stores.folders.create({ name: 'Research' });
  const researchId = research.success ? research.data.id : '';
  const papers = await stores.folders.create({ name: 'Papers', parentId: researchId });
  const papersId = papers.success ? papers.data.id : '';
  await stores.folders.create({ name: 'Inspiration' });
  await stores.folderItems.add(researchId, 1);
  await stores.folderItems.add(papersId, 2);
  return { research: researchId, papers: papersId };
}

beforeEach(async () => {
  stubElementWidth(1000);
  vi.stubGlobal('scrollTo', vi.fn());
  const db = getDb();
  await Promise.all(
    [
      db.repos,
      db.tags,
      db.repoTags,
      db.notes,
      db.links,
      db.savedRepos,
      db.folders,
      db.folderItems,
    ].map((table) => table.clear()),
  );
  await createRepoStore(db).putMany([
    storedRepo(1, { fullName: 'example-org/catalog', description: 'A catalog of stars' }),
    storedRepo(2, { fullName: 'example-org/atlas', description: 'Maps and tiles' }),
    storedRepo(3, { fullName: 'example-org/compass', description: 'Finds north' }),
  ]);
});

describe('FolderView', () => {
  it('shows the folder with its subfolders, its name and its count', async () => {
    const { research } = await seedFolders();
    renderLibrary(`#/folders/${research}`);

    expect(await screen.findByRole('heading', { level: 1, name: 'Research' })).toBeDefined();
    await waitFor(async () => {
      expect(await shownNames()).toEqual(['example-org/catalog', 'example-org/atlas']);
    });
    expect(
      within(screen.getByRole('main')).getByText('2 repositories', { exact: true }),
    ).toBeDefined();
    expect(screen.getByText(/Includes 1 subfolder/u)).toBeDefined();
    const tree = screen.getByRole('tree', { name: en['folders.tree'] });
    expect(
      within(tree)
        .getByRole('treeitem', { name: /Research/u })
        .getAttribute('aria-selected'),
    ).toBe('true');
  });

  it('searches inside the folder only', async () => {
    const { research } = await seedFolders();
    renderLibrary(`#/folders/${research}?q=maps`);

    await waitFor(async () => {
      expect(await shownNames()).toEqual(['example-org/atlas']);
    });
    fireEvent.change(screen.getByRole('searchbox', { name: en['search.label'] }), {
      target: { value: 'north' },
    });
    await waitFor(() => {
      expect(screen.queryByRole('list', { name: en['grid.label'] })).toBeNull();
    });
    expect(window.location.hash).toBe(`#/folders/${research}?q=north`);
  });

  it('opens another folder from the sidebar tree', async () => {
    const { papers } = await seedFolders();
    renderLibrary('#/');
    fireEvent.click(await screen.findByRole('treeitem', { name: /Papers/u }));

    expect(window.location.hash).toBe(`#/folders/${papers}`);
    expect(await screen.findByRole('heading', { level: 1, name: 'Papers' })).toBeDefined();
    await waitFor(async () => {
      expect(await shownNames()).toEqual(['example-org/atlas']);
    });
  });

  it('says so when the folder no longer exists, with a way back', async () => {
    await seedFolders();
    renderLibrary('#/folders/no-such-folder');

    expect(await screen.findByText(en['folders.missing.title'])).toBeDefined();
    fireEvent.click(screen.getByRole('button', { name: en['folders.missing.back'] }));
    expect(window.location.hash).toBe('#/');
  });

  it('shows the unsorted view from the sidebar: no tags and no folders', async () => {
    await seedFolders();
    renderLibrary('#/');
    fireEvent.click(await screen.findByRole('button', { name: /^Unsorted/u }));

    expect(window.location.hash).toBe('#/?unsorted=1');
    expect(await screen.findByRole('heading', { level: 1, name: en['head.unsorted.title'] }));
    await waitFor(async () => {
      expect(await shownNames()).toEqual(['example-org/compass']);
    });
    expect(screen.getByRole('button', { name: /^All/u }).getAttribute('aria-pressed')).toBe(
      'false',
    );
  });
});
