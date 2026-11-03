import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { storedRepo } from '../../../tests/fixtures/corpus';
import { createDb, type RepoOrganizerDb } from '@/shared/db/db';
import type { Repo } from '@/shared/db/types';
import { createLogger } from '@/shared/logger';
import { createRepoStore } from './repo-store';

let db: RepoOrganizerDb;

beforeEach(() => {
  db = createDb(`test-${crypto.randomUUID()}`);
});

afterEach(async () => {
  await db.delete();
});

describe('createRepoStore: writes', () => {
  it('validates records, writes the valid ones and reports the skipped ones', async () => {
    const log = createLogger({ dev: false });
    const store = createRepoStore(db, log);
    const broken = { ...storedRepo(2), fullName: 'example-user/secret-name', htmlUrl: 'nope' };

    const result = await store.putMany([storedRepo(1), broken, storedRepo(3)]);

    expect(result).toEqual({ written: 2, skipped: 1, skippedIds: [2] });
    expect(await store.count()).toBe(2);
    expect(log.entries()[0]).toMatchObject({ level: 'warn', context: { count: 1 } });
    expect(JSON.stringify(log.entries())).not.toContain('secret-name');
  });

  it('replaces a record with the same id (a rename keeps one row)', async () => {
    const store = createRepoStore(db);
    await store.putMany([storedRepo(1)]);

    await store.putMany([storedRepo(1, { fullName: 'example-user/renamed' })]);

    expect(await store.count()).toBe(1);
    expect(await store.findById(1)).toMatchObject({ fullName: 'example-user/renamed' });
  });

  it('deletes records by id', async () => {
    const store = createRepoStore(db);
    await store.putMany([storedRepo(1), storedRepo(2), storedRepo(3)]);

    await store.deleteMany([1, 3]);

    expect((await store.findAll()).map((repo) => repo.id)).toEqual([2]);
  });
});

describe('createRepoStore: reads', () => {
  it('finds records by id and answers null for a missing one', async () => {
    const store = createRepoStore(db);
    await store.putMany([storedRepo(5)]);

    expect(await store.findById(5)).toEqual(storedRepo(5));
    expect(await store.findById(6)).toBeNull();
  });

  it('returns a map of the stored records among the ids asked', async () => {
    const store = createRepoStore(db);
    await store.putMany([storedRepo(1), storedRepo(2)]);

    const found = await store.findByIds([2, 9, 1]);

    expect([...found.keys()].toSorted()).toEqual([1, 2]);
    expect(found.get(2)).toEqual(storedRepo(2));
  });

  it('lists records in id order with an offset and a limit', async () => {
    const store = createRepoStore(db);
    await store.putMany([storedRepo(30), storedRepo(10), storedRepo(20), storedRepo(40)]);

    expect((await store.list(1, 2)).map((repo) => repo.id)).toEqual([20, 30]);
    expect((await store.list(3, 10)).map((repo) => repo.id)).toEqual([40]);
    expect(await store.list(9, 10)).toEqual([]);
  });

  it('finds the newest starred_at among the records a run saw', async () => {
    const store = createRepoStore(db);
    const seenBy = (runId: string): Pick<Repo, 'seen'> => ({
      seen: { starredRunId: runId, ownedRunId: null },
    });
    await store.putMany([
      storedRepo(1, { starredAt: '2026-10-01T00:00:00Z', ...seenBy('run-a') }),
      storedRepo(2, { starredAt: '2026-10-03T00:00:00.500Z', ...seenBy('run-a') }),
      storedRepo(3, { starredAt: '2026-10-09T00:00:00Z', ...seenBy('run-old') }),
      storedRepo(4, { starredAt: null, ...seenBy('run-a') }),
    ]);

    expect(await store.newestStarredAt('run-a')).toBe('2026-10-03T00:00:00.500Z');
    expect(await store.newestStarredAt('run-none')).toBeNull();
  });
});
