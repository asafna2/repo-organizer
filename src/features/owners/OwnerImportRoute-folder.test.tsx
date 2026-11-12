import { act, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { folderFixture } from '../../../tests/fixtures/folders';
import { playBackground } from '../../../tests/support/background';
import { setupTestDb } from '../../../tests/support/corpus-sync';
import { plain, renderIn } from '../../../tests/support/ui';
import { logger } from '@/shared/logger';
import { OwnerImportRoute } from './OwnerImportRoute';

// The user's question (2026-11-12): "If I add a folder that already exists, will I get a
// warning?" An owner import fills a live top-level folder of the owner's name instead of making a
// second one (D47; the key the plan compares: case and spaces aside), and the picker's folder
// choice says so, read live from the database: a folder made or deleted meanwhile shows at once.

const LOGIN = 'example-team';
const NEW = `Put them in a new folder named ${LOGIN}`;
const EXISTING = `Put them in your existing folder ${LOGIN}`;

const testDb = setupTestDb();

const ROW = {
  id: 1,
  name: 'flight-software',
  description: null,
  isFork: false,
  isArchived: false,
  state: 'new',
};

/** The background: one new repository of the owner, and no earlier import. */
function playOwner(): void {
  playBackground(({ type }) => {
    if (type === 'owner/listRepos') {
      const listed = { ownerType: 'Organization', hasNext: false, skipped: 0 };
      return { ...listed, rows: [ROW], canWriteStars: true };
    }
    return type === 'owner/importStatus' ? { status: null } : 'errors.messaging.unsupported';
  });
}

function renderRoute(db = testDb()): void {
  playOwner();
  renderIn('en', <OwnerImportRoute login={LOGIN} onNavigate={vi.fn()} db={db} />);
}

const folderBox = (label: string) =>
  screen.findByRole<HTMLInputElement>('checkbox', { name: (name) => plain(name) === label });

describe('OwnerImportRoute, the folder named after the owner', () => {
  it('offers the existing folder when a live top-level folder has that name', async () => {
    const db = testDb();
    await db.folders.bulkPut([folderFixture('mine', { name: '  Example-Team ' })]);
    renderRoute(db);

    expect((await folderBox(EXISTING)).checked).toBe(true);
    expect(screen.queryByRole('checkbox', { name: (name) => plain(name) === NEW })).toBeNull();
  });

  it('offers a new folder past a subfolder or a deleted one, and follows each change', async () => {
    const db = testDb();
    await db.folders.bulkPut([
      folderFixture('work'),
      folderFixture('inner', { name: LOGIN, parentId: 'work' }),
      folderFixture('gone', { name: LOGIN, deletedAt: '2026-11-02T10:00:00.000Z' }),
    ]);
    renderRoute(db);
    expect(await folderBox(NEW)).toBeTruthy();

    await act(async () => {
      await db.folders.put(folderFixture('mine', { name: LOGIN.toUpperCase() }));
    });
    expect(await folderBox(EXISTING)).toBeTruthy();

    await act(async () => {
      await db.folders.delete('mine');
    });
    expect(await folderBox(NEW)).toBeTruthy();
  });

  it('offers a new folder, and logs a warning, when the folders cannot be read', async () => {
    const db = testDb();
    await db.folders.bulkPut([folderFixture('mine', { name: LOGIN })]);
    vi.spyOn(db.folders, 'toArray').mockRejectedValue(new Error('The database is broken.'));
    const warn = vi.spyOn(logger, 'warn');
    renderRoute(db);

    expect(await folderBox(NEW)).toBeTruthy();
    await waitFor(() => {
      expect(warn).toHaveBeenCalled();
    });
  });
});
