import { describe, expect, it } from 'vitest';
import { storedRepo } from '../../../tests/fixtures/corpus';
import { exportFileFixture } from '../../../tests/fixtures/export-file';
import { setupTestDb } from '../../../tests/support/corpus-sync';
import { APP_VERSION, successOf } from '../../../tests/support/export-import';
import { USER_NOW, idSequence, testStoreDeps } from '../../../tests/support/user-data';
import { createSavedStore } from '@/features/saved/saved-store';
import type { Repo } from '@/shared/db/types';
import { fixedClock } from '@/shared/time/clock';
import { validateExportFile } from './export-file-schema';
import { importUserData, undoImport } from './import';

// Review H1: an import or its undo can end saved states without the saved store. The row of a
// repository left with no source (not starred, owned or saved) turns gone in the same
// transaction (FR-02: its user data stays, and the 30-day cleanup applies).
const testDb = setupTestDb();
const IMPORT_NOW = USER_NOW + 3_600_000;
const UNDO_NOW = USER_NOW + 7_200_000;
const iso = (ms: number) => new Date(ms).toISOString();

function importOptions() {
  return { appVersion: APP_VERSION, clock: fixedClock(IMPORT_NOW), newId: idSequence('backup') };
}

/** The row of a saved repository as the refresh writes it: no GitHub source. */
function savedRow(id: number, overrides: Partial<Repo> = {}): Repo {
  return storedRepo(id, {
    sources: { starred: false, owned: false },
    starredAt: null,
    seen: { starredRunId: null, ownedRunId: null },
    ...overrides,
  });
}

async function saveLocally(repoId: number): Promise<void> {
  const fullName = `example-org/saved-${String(repoId)}`;
  await createSavedStore(testDb(), testStoreDeps(testDb())).save({
    repoId,
    nodeId: null,
    fullName,
  });
}

describe('import and the rows of saved repositories (review H1)', () => {
  it('marks the row gone when a replace import ends the only source of a repository', async () => {
    await saveLocally(201);
    await testDb().repos.bulkPut([savedRow(201), storedRepo(202)]);
    const parsed = await successOf(validateExportFile(exportFileFixture()));

    await successOf(importUserData(testDb(), parsed, 'replace', importOptions()));

    expect(await testDb().repos.get(201)).toEqual(
      savedRow(201, { status: 'gone', goneAt: iso(IMPORT_NOW) }),
    );
    expect(await testDb().repos.get(202)).toEqual(storedRepo(202));
  });

  it('keeps the row of a repository that the file saves', async () => {
    await testDb().repos.put(savedRow(102));
    const parsed = await successOf(validateExportFile(exportFileFixture()));

    await successOf(importUserData(testDb(), parsed, 'replace', importOptions()));

    expect(await testDb().repos.get(102)).toEqual(savedRow(102));
  });

  it('marks the refreshed rows of a merge gone when the merge is undone', async () => {
    const parsed = await successOf(validateExportFile(exportFileFixture()));
    const outcome = await successOf(importUserData(testDb(), parsed, 'merge', importOptions()));
    // The next clean full sync refreshes the saved repository the merge added.
    await testDb().repos.put(savedRow(102));

    await successOf(undoImport(testDb(), outcome.backupId, { clock: fixedClock(UNDO_NOW) }));

    expect(await testDb().savedRepos.count()).toBe(0);
    expect(await testDb().repos.get(102)).toEqual(
      savedRow(102, { status: 'gone', goneAt: iso(UNDO_NOW) }),
    );
  });
});
