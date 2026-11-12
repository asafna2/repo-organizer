import { act, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { folderFixture } from '../../../tests/fixtures/folders';
import { playBackground } from '../../../tests/support/background';
import { setupTestDb } from '../../../tests/support/corpus-sync';
import { plain, renderIn } from '../../../tests/support/ui';
import { testStoreDeps } from '../../../tests/support/user-data';
import { createFolderStore } from '@/features/folders/folder-store';
import { logger } from '@/shared/logger';
import { OwnerImportRoute } from './OwnerImportRoute';

// The user's question (2026-11-12): "If I add a folder that already exists, will I get a
// warning?" An owner import fills a live top-level folder of the owner's name instead of making a
// second one (D47; the key the plan compares: case and spaces aside), and the picker's folder
// choice says so, read live from the database: a folder made or deleted meanwhile shows at once.
// Code review L5: a later read that fails keeps the last answer, and the warning says why. L6:
// the choice is busy (aria-busy) until the first read, so a test waits for that read.

const LOGIN = 'example-team';
const NEW = `Put them in a new folder named ${LOGIN}`;
const EXISTING = `Put them in your existing folder ${LOGIN}`;
const WARNING = 'The folders could not be read for the owner import.';

const testDb = setupTestDb();

/** What IndexedDB rejects with when a read fails. */
class UnknownError extends Error {
  override name = 'UnknownError';
}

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

/** The folder choice named `label`, once the folders were read: no longer busy. */
async function folderBox(label: string): Promise<HTMLInputElement> {
  const box = await screen.findByRole<HTMLInputElement>('checkbox', {
    name: (name) => plain(name) === label,
    busy: false,
  });
  expect(box.getAttribute('aria-busy')).toBe('false');
  return box;
}

const quietWarn = () => vi.spyOn(logger, 'warn').mockImplementation(() => undefined);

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

    // The app deletes a folder as a tombstone (D42), never by removing the row.
    const folders = createFolderStore(db, testStoreDeps(db, 'folder'));
    await act(async () => {
      expect((await folders.remove('mine')).success).toBe(true);
    });
    expect(await folderBox(NEW)).toBeTruthy();
  });

  it('offers a new folder, and says why, when the first read fails', async () => {
    const db = testDb();
    await db.folders.bulkPut([folderFixture('mine', { name: LOGIN })]);
    vi.spyOn(db.folders, 'toArray').mockRejectedValue(new UnknownError('The read failed.'));
    const warn = quietWarn();
    renderRoute(db);

    expect(await folderBox(NEW)).toBeTruthy();
    expect(warn).toHaveBeenCalledExactlyOnceWith(WARNING, { reason: 'UnknownError' });
  });

  it('keeps the existing folder when a later read fails, and says why', async () => {
    const db = testDb();
    await db.folders.bulkPut([folderFixture('mine', { name: LOGIN })]);
    const warn = quietWarn();
    renderRoute(db);
    expect(await folderBox(EXISTING)).toBeTruthy();

    vi.spyOn(db.folders, 'toArray').mockRejectedValue(new UnknownError('The read failed.'));
    await act(async () => {
      await db.folders.put(folderFixture('work'));
    });
    await waitFor(() => {
      expect(warn).toHaveBeenCalledExactlyOnceWith(WARNING, { reason: 'UnknownError' });
    });

    expect(await folderBox(EXISTING)).toBeTruthy();
  });
});
