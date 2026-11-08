import { describe, expect, it } from 'vitest';
import { storedRepo } from '../../../tests/fixtures/corpus';
import { setupTestDb } from '../../../tests/support/corpus-sync';
import {
  TEST_DEVICE,
  USER_NOW_ISO,
  stampAt,
  testStoreDeps,
} from '../../../tests/support/user-data';
import { createRepoStore } from '@/features/corpus/repo-store';
import type { Repo } from '@/shared/db/types';
import { createSavedStore } from './saved-store';

const testDb = setupTestDb();

function setup() {
  const deps = testStoreDeps(testDb());
  return { ...deps, saved: createSavedStore(testDb(), deps) };
}

const INPUT = { repoId: 2001, nodeId: 'R_example_2001', fullName: 'example-org/kept-repo' };

describe('saved-store: save', () => {
  it('saves a repository that is not starred or owned', async () => {
    const { saved } = setup();

    const result = await saved.save(INPUT);

    const record = {
      ...INPUT,
      savedAt: USER_NOW_ISO,
      importBatchId: null,
      updatedAt: USER_NOW_ISO,
      deletedAt: null,
      deviceId: TEST_DEVICE,
    };
    expect(result).toEqual({ success: true, data: record });
    expect(await saved.get(INPUT.repoId)).toEqual(record);
    expect(await saved.listLive()).toEqual([record]);
  });

  it('is idempotent: saving again returns the same record without a new stamp', async () => {
    const { saved, clock } = setup();
    const first = await saved.save(INPUT);
    clock.advance(60_000);

    expect(await saved.save(INPUT)).toEqual(first);
    expect(await saved.findAll()).toHaveLength(1);
  });

  it('refuses a repository that is already starred or owned, and stores nothing', async () => {
    const { saved } = setup();
    await createRepoStore(testDb()).putMany([
      storedRepo(1, { sources: { starred: true, owned: false } }),
      storedRepo(2, { sources: { starred: false, owned: true }, starredAt: null }),
    ]);

    for (const repoId of [1, 2]) {
      const fullName = `example-user/repo-${String(repoId)}`;
      expect(await saved.save({ repoId, nodeId: null, fullName })).toEqual({
        success: false,
        error: { code: 'already-sourced', messageKey: 'errors.saved.alreadySourced' },
      });
    }
    expect(await saved.findAll()).toEqual([]);
  });

  it('saves a repository whose record has no source left (for example a gone one)', async () => {
    const { saved } = setup();
    await createRepoStore(testDb()).putMany([
      storedRepo(3, {
        sources: { starred: false, owned: false },
        starredAt: null,
        status: 'gone',
        goneAt: '2026-10-01T00:00:00Z',
      }),
    ]);

    const result = await saved.save({ repoId: 3, nodeId: null, fullName: 'example-user/repo-3' });

    expect(result).toMatchObject({ success: true, data: { repoId: 3, nodeId: null } });
  });

  it('records the import batch that saved it (P7 undo)', async () => {
    const { saved } = setup();

    const result = await saved.save({ ...INPUT, importBatchId: 'batch-1' });

    expect(result).toMatchObject({ success: true, data: { importBatchId: 'batch-1' } });
  });

  it('refuses input that is not a repository, without a change', async () => {
    const { saved } = setup();

    expect(await saved.save({ ...INPUT, fullName: 'not a full name' })).toMatchObject({
      success: false,
      error: { code: 'invalid' },
    });
    expect(await saved.save({ ...INPUT, repoId: -4 })).toMatchObject({ success: false });
    expect(await saved.findAll()).toEqual([]);
  });
});

describe('saved-store: remove', () => {
  it('ends the saved state with a tombstone (also used after a star, T3.25)', async () => {
    const { saved, clock } = setup();
    await saved.save(INPUT);
    clock.advance(1000);

    expect(await saved.remove(INPUT.repoId)).toEqual({ success: true, data: undefined });

    expect(await saved.get(INPUT.repoId)).toBeNull();
    expect(await saved.listLive()).toEqual([]);
    expect(await saved.findAll()).toMatchObject([
      { repoId: INPUT.repoId, deletedAt: stampAt(1000), updatedAt: stampAt(1000) },
    ]);
  });

  it('is idempotent for a repository that is not saved', async () => {
    const { saved } = setup();

    expect(await saved.remove(9999)).toEqual({ success: true, data: undefined });
    expect(await saved.findAll()).toEqual([]);
  });

  it('saves a removed repository again with a new saved date', async () => {
    const { saved, clock } = setup();
    await saved.save(INPUT);
    await saved.remove(INPUT.repoId);
    clock.advance(3_600_000);

    expect(await saved.save(INPUT)).toMatchObject({
      success: true,
      data: { savedAt: stampAt(3_600_000), deletedAt: null },
    });
  });
});

// Review H1: a saved repository's row has no GitHub source, so ending the save must not leave it
// active with no source at all. It turns gone (FR-02: user data kept, the 30-day cleanup applies).
describe('saved-store: remove and the corpus row (review H1)', () => {
  const savedRow = (id: number, overrides: Partial<Repo> = {}): Repo =>
    storedRepo(id, {
      sources: { starred: false, owned: false },
      starredAt: null,
      seen: { starredRunId: null, ownedRunId: null },
      ...overrides,
    });

  it('marks the row of a repository with no other source gone, at the removal stamp', async () => {
    const { saved, clock } = setup();
    await createRepoStore(testDb()).putMany([savedRow(INPUT.repoId)]);
    await saved.save(INPUT);
    clock.advance(1000);

    expect(await saved.remove(INPUT.repoId)).toEqual({ success: true, data: undefined });

    expect(await testDb().repos.get(INPUT.repoId)).toEqual(
      savedRow(INPUT.repoId, { status: 'gone', goneAt: stampAt(1000) }),
    );
  });

  it('leaves the row active when the repository got a GitHub source meanwhile', async () => {
    const { saved } = setup();
    await saved.save(INPUT);
    await createRepoStore(testDb()).putMany([storedRepo(INPUT.repoId)]);

    await saved.remove(INPUT.repoId);

    expect(await testDb().repos.get(INPUT.repoId)).toEqual(storedRepo(INPUT.repoId));
  });

  it('gives the row the starred source instead after a star from the extension (T3.25)', async () => {
    const { saved, clock } = setup();
    await createRepoStore(testDb()).putMany([
      savedRow(INPUT.repoId, { status: 'gone', goneAt: '2026-10-01T00:00:00.000Z' }),
    ]);
    await saved.save(INPUT);
    clock.advance(1000);

    expect(await saved.remove(INPUT.repoId, { starred: true })).toEqual({
      success: true,
      data: undefined,
    });

    expect(await saved.get(INPUT.repoId)).toBeNull();
    expect(await testDb().repos.get(INPUT.repoId)).toEqual(
      savedRow(INPUT.repoId, {
        sources: { starred: true, owned: false },
        starredAt: stampAt(1000),
      }),
    );
  });

  it('changes no row when the repository was not saved', async () => {
    const { saved } = setup();
    await createRepoStore(testDb()).putMany([savedRow(5)]);

    await saved.remove(5);

    expect(await testDb().repos.get(5)).toEqual(savedRow(5));
  });
});
