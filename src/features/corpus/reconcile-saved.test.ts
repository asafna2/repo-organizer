import Dexie from 'dexie';
import { describe, expect, it } from 'vitest';
import { storedRepo } from '../../../tests/fixtures/corpus';
import {
  SYNC_NOW,
  SYNC_NOW_ISO,
  setupTestDb,
  starCheck,
  starredBy,
} from '../../../tests/support/corpus-sync';
import { testClient } from '../../../tests/support/github-client';
import { seedUserData, testStoreDeps } from '../../../tests/support/user-data';
import { createSavedStore } from '@/features/saved/saved-store';
import type { Repo } from '@/shared/db/types';
import { createLogger } from '@/shared/logger';
import { manualClock } from '@/shared/time/clock';
import {
  GONE_RETENTION_MS,
  purgeGoneRepos,
  reconcileSource,
  type ReconcileDeps,
} from './reconcile';
import { createRepoStore } from './repo-store';

// Reconcile with the Phase 3 user data (FR-19, PRD 3.5): the two-miss policy of the Phase 2
// review never turns a saved repository gone, in any of its paths, and the 30-day cleanup keeps
// gone repositories with user data. The default probes run inside the writing transactions.
const testDb = setupTestDb();
const DAY_MS = 24 * 60 * 60_000;
// The user data tables the probes read, with the folder tables of Phase 4 (T4.05), the follow-up
// table of Phase 5 (T5.05), and `repos`.
const USER_TABLES = [
  'folderItems',
  'folders',
  'followUps',
  'links',
  'notes',
  'repoTags',
  'repos',
  'savedRepos',
  'tags',
];

function reconcileDeps(overrides: Partial<ReconcileDeps> = {}): ReconcileDeps {
  return {
    db: testDb(),
    client: testClient(),
    clock: manualClock(SYNC_NOW),
    logger: createLogger({ dev: false }),
    ...overrides,
  };
}

async function stored(id: number): Promise<Repo | null> {
  return createRepoStore(testDb()).findById(id);
}

// A repository is saved while it has no source; it can be starred or owned later, outside the
// extension (on github.com), and then lose that source again.
async function saveRepo(id: number): Promise<void> {
  const saved = createSavedStore(testDb(), testStoreDeps(testDb()));
  await saved.save({ repoId: id, nodeId: null, fullName: `example-user/repo-${String(id)}` });
}

const ownedBy = (runId: string): Partial<Repo> => ({
  sources: { starred: false, owned: true },
  seen: { starredRunId: null, ownedRunId: runId },
  starredAt: null,
});

/** A probe that finds nothing and remembers the transaction it ran in. */
function scopeProbe() {
  let scope: { readonly mode: string | null; readonly stores: readonly string[] } = {
    mode: null,
    stores: [],
  };
  const probe = () => {
    const transaction = Dexie.currentTransaction;
    scope = { mode: transaction.mode, stores: [...transaction.storeNames].toSorted() };
    return Promise.resolve(new Set<number>());
  };
  return { probe, scope: () => scope };
}

describe('reconcile and saved repositories (FR-19)', () => {
  it('keeps a saved repository active when a star check removes its star', async () => {
    await saveRepo(11);
    await createRepoStore(testDb()).putMany([storedRepo(11, starredBy('run-0'))]);
    starCheck();

    const result = await reconcileSource(reconcileDeps(), 'starred', 'run-9');

    expect(result).toMatchObject({ removed: 1, gone: 0 });
    expect(await stored(11)).toMatchObject({
      sources: { starred: false, owned: false },
      starredAt: null,
      status: 'active',
      goneAt: null,
    });
  });

  it('keeps a saved repository active when a run that was not clean removes its star', async () => {
    await saveRepo(17);
    await createRepoStore(testDb()).putMany([storedRepo(17, starredBy('run-0'))]);
    starCheck();

    const result = await reconcileSource(reconcileDeps(), 'starred', 'run-9', { clean: false });

    expect(result).toMatchObject({ removed: 1, gone: 0 });
    expect(await stored(17)).toMatchObject({ status: 'active', sources: { starred: false } });
  });

  it('keeps a saved repository active when a second run misses its star unchecked', async () => {
    await saveRepo(15);
    await createRepoStore(testDb()).putMany([storedRepo(15, starredBy('run-0'))]);
    const deps = reconcileDeps({ verifyLimit: 0 });

    expect(await reconcileSource(deps, 'starred', 'run-9')).toMatchObject({ marked: 1 });
    const second = await reconcileSource(deps, 'starred', 'run-10');

    expect(second).toMatchObject({ removed: 1, gone: 0 });
    expect(await stored(15)).toMatchObject({
      sources: { starred: false, owned: false },
      starredAt: null,
      status: 'active',
      goneAt: null,
    });
  });

  it('keeps a saved repository active when two complete runs miss it in the owned list', async () => {
    await saveRepo(12);
    await createRepoStore(testDb()).putMany([storedRepo(12, ownedBy('run-0'))]);

    expect(await reconcileSource(reconcileDeps(), 'owned', 'run-9')).toMatchObject({ marked: 1 });
    expect(await stored(12)).toMatchObject({ status: 'active', sources: { owned: true } });
    const second = await reconcileSource(reconcileDeps(), 'owned', 'run-10');

    expect(second).toMatchObject({ removed: 1, gone: 0 });
    expect(await stored(12)).toMatchObject({ status: 'active', sources: { owned: false } });
  });

  it('marks a repository gone when it was saved once but is not saved now', async () => {
    await saveRepo(13);
    await createSavedStore(testDb()).remove(13);
    await createRepoStore(testDb()).putMany([storedRepo(13, starredBy('run-0'))]);
    starCheck();

    await reconcileSource(reconcileDeps(), 'starred', 'run-9');

    expect(await stored(13)).toMatchObject({ status: 'gone', goneAt: SYNC_NOW_ISO });
  });

  it('asks an injected saved probe when one is given', async () => {
    await createRepoStore(testDb()).putMany([storedRepo(14, starredBy('run-0'))]);
    starCheck();
    const isSaved = (ids: readonly number[]) => Promise.resolve(new Set(ids));

    await reconcileSource(reconcileDeps({ isSaved }), 'starred', 'run-9');

    expect(await stored(14)).toMatchObject({ status: 'active' });
  });

  it('asks the saved probe inside the transaction that writes the removals', async () => {
    await createRepoStore(testDb()).putMany([storedRepo(16, starredBy('run-0'))]);
    starCheck();
    const { probe, scope } = scopeProbe();

    await reconcileSource(reconcileDeps({ isSaved: probe }), 'starred', 'run-9');

    expect(scope()).toEqual({ mode: 'readwrite', stores: USER_TABLES });
  });
});

describe('purgeGoneRepos with the user data of Phase 3', () => {
  const expired = (id: number): Repo =>
    storedRepo(id, {
      sources: { starred: false, owned: false },
      starredAt: null,
      status: 'gone',
      goneAt: new Date(SYNC_NOW - GONE_RETENTION_MS - DAY_MS).toISOString(),
    });

  it('keeps gone repositories with a tag, a note, a link or a saved state by default', async () => {
    await createRepoStore(testDb()).putMany([1, 2, 3, 4, 5, 6].map(expired));
    await seedUserData(testDb());

    const deleted = await purgeGoneRepos(reconcileDeps());

    expect(deleted).toBe(2);
    expect((await createRepoStore(testDb()).findAll()).map((repo) => repo.id)).toEqual([
      1, 2, 3, 4,
    ]);
  });

  it('holds the user data tables of the probes in its transaction by default', async () => {
    await createRepoStore(testDb()).putMany([expired(1)]);
    const { probe, scope } = scopeProbe();

    expect(await purgeGoneRepos(reconcileDeps({ hasUserData: probe }))).toBe(1);
    expect(scope()).toEqual({ mode: 'readwrite', stores: USER_TABLES });
  });
});

// Review H1: a row that is neither starred nor owned stays active only while it is saved. A
// replace import, an undo or (later) Gist sync can end a save without touching `repos`; the purge
// that follows every completed sync retires such rows like any repository that left GitHub.
describe('purgeGoneRepos and rows left without a source (review H1)', () => {
  const unsourced = (id: number, overrides: Partial<Repo> = {}): Repo =>
    storedRepo(id, {
      sources: { starred: false, owned: false },
      starredAt: null,
      seen: { starredRunId: null, ownedRunId: null },
      ...overrides,
    });

  it('marks active rows that are not starred, owned or saved gone, and keeps their user data', async () => {
    await createRepoStore(testDb()).putMany([
      unsourced(1),
      unsourced(2),
      storedRepo(3),
      storedRepo(4, ownedBy('run-0')),
    ]);
    await saveRepo(2);
    await seedUserData(testDb());

    expect(await purgeGoneRepos(reconcileDeps())).toBe(0);

    expect(await stored(1)).toEqual(unsourced(1, { status: 'gone', goneAt: SYNC_NOW_ISO }));
    expect(await stored(2)).toEqual(unsourced(2));
    expect(await stored(3)).toEqual(storedRepo(3));
    expect(await stored(4)).toEqual(storedRepo(4, ownedBy('run-0')));
    expect(await testDb().repoTags.where('repoId').equals(1).count()).toBe(1);
  });

  it('deletes a retired row without user data only 30 days later', async () => {
    const clock = manualClock(SYNC_NOW);
    await createRepoStore(testDb()).putMany([unsourced(7)]);

    expect(await purgeGoneRepos(reconcileDeps({ clock }))).toBe(0);
    expect(await stored(7)).toMatchObject({ status: 'gone', goneAt: SYNC_NOW_ISO });
    clock.advance(GONE_RETENTION_MS);
    expect(await purgeGoneRepos(reconcileDeps({ clock }))).toBe(1);
  });

  it('asks the injected saved probe inside the purge transaction', async () => {
    await createRepoStore(testDb()).putMany([unsourced(8), unsourced(9)]);
    const { probe, scope } = scopeProbe();
    const isSaved = async (ids: readonly number[]) => {
      await probe();
      return new Set(ids.filter((id) => id === 9));
    };

    await purgeGoneRepos(reconcileDeps({ isSaved }));

    expect(scope()).toEqual({ mode: 'readwrite', stores: USER_TABLES });
    expect(await stored(8)).toMatchObject({ status: 'gone' });
    expect(await stored(9)).toMatchObject({ status: 'active' });
  });
});
