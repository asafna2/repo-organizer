import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { storedRepo } from '../../../tests/fixtures/corpus';
import { renderIn, stubElementWidth } from '../../../tests/support/ui';
import { createRepoStore } from '@/features/corpus/repo-store';
import type { SyncStatusState } from '@/features/corpus/use-sync-status';
import { LibraryRoute } from '@/features/dashboard-ui/LibraryRoute';
import { createUserStores } from '@/features/dashboard-ui/user-stores';
import { getDb } from '@/shared/db/db';
import { en } from '@/shared/i18n/en';
import { isLive } from '@/shared/sync-meta/sync-meta';

// T4.13, FR-17: a folder's own links live in its head, with the same form, rules and limits as
// a repository's links; they belong to the folder, not to the repositories in it.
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
  await Promise.all([db.repos, db.folders, db.folderItems, db.links].map((table) => table.clear()));
  await createRepoStore(db).putMany([storedRepo(1)]);
});

describe('folder links', () => {
  it('adds a link to the folder from its head, and refuses a forbidden one', async () => {
    const stores = createUserStores(getDb());
    const created = await stores.folders.create({ name: 'Research' });
    const research = created.success ? created.data.id : '';
    await stores.folderItems.add(research, 1);
    window.history.replaceState(null, '', `#/folders/${research}`);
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
    const links = await screen.findByRole('region', { name: en['folders.links'] });
    const url = within(links).getByRole('textbox', { name: en['links.url'] });

    fireEvent.change(url, { target: { value: 'javascript:alert(1)' } });
    fireEvent.submit(url);
    expect((await within(links).findByRole('alert')).textContent).toBe(en['errors.links.scheme']);

    fireEvent.change(url, { target: { value: 'drive.google.com/file/d/plan' } });
    fireEvent.submit(url);
    await waitFor(() => {
      expect(within(links).getAllByRole('link')).toHaveLength(1);
    });
    const stored = (await getDb().links.toArray()).filter(isLive);
    expect(stored).toEqual([
      expect.objectContaining({
        folderId: research,
        repoId: null,
        url: 'https://drive.google.com/file/d/plan',
      }),
    ]);
  });
});
