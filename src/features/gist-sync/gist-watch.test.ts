// T8.07 (PRD 3.7): a write to the user data, from any context, starts the debounce; a write to
// another table (the corpus, the sync's own state) or another database does not.
import { describe, expect, it, vi } from 'vitest';
import { setupTestDb } from '../../../tests/support/corpus-sync';
import { sampleRepo } from '../../../tests/fixtures/repos';
import { meta, note } from '../../../tests/support/sync-data';
import { isUserDataPart, watchUserData } from './gist-watch';

const testDb = setupTestDb();

describe('isUserDataPart', () => {
  it('counts the user data tables of the database only', () => {
    expect(isUserDataPart('idb://repo-organizer/notes/', 'repo-organizer')).toBe(true);
    expect(isUserDataPart('idb://repo-organizer/repoTags/repoId', 'repo-organizer')).toBe(true);
    expect(isUserDataPart('idb://repo-organizer/repos/', 'repo-organizer')).toBe(false);
    expect(isUserDataPart('idb://repo-organizer/gistState/', 'repo-organizer')).toBe(false);
    expect(isUserDataPart('idb://other/notes/', 'repo-organizer')).toBe(false);
  });
});

describe('watchUserData', () => {
  it('calls back after a write to a user data table, not after a corpus write', async () => {
    const db = testDb();
    // Opening a new database reports every table once; the debounce then finds no edit.
    await db.open();
    const onChange = vi.fn();
    const stop = watchUserData(onChange, db.name);

    await db.repos.put(sampleRepo());
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(onChange).not.toHaveBeenCalled();
    await db.notes.put(note(1, 'A note', meta(0)));
    await vi.waitFor(() => expect(onChange).toHaveBeenCalled());
    stop();
  });
});
