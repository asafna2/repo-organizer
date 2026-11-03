import { HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import { restRepoJson, starredItemsJson, storedRepo } from '../../../tests/fixtures/corpus';
import { starredHandler, userReposHandler } from '../../../tests/msw/handlers/github-rest';
import { server } from '../../../tests/msw/server';
import {
  SYNC_NOW,
  failOnce,
  setupTestDb,
  starCheck,
  starredBy,
  syncDeps,
} from '../../../tests/support/corpus-sync';
import { createNoteStore } from '@/features/notes/note-store';
import { createSavedStore } from '@/features/saved/saved-store';
import type { Repo } from '@/shared/db/types';
import { resumeSync, runFullSync } from './corpus-sync';
import { GONE_RETENTION_MS } from './reconcile';
import { createRepoStore } from './repo-store';

// Reconcile as the full sync runs it (PRD 3.5): only a complete run removes, and only what it
// could not have seen.
const testDb = setupTestDb();

async function stored(id: number): Promise<Repo | null> {
  return createRepoStore(testDb()).findById(id);
}

describe('reconcile inside the full sync', () => {
  it('records removals only after a complete run, never after an interrupted one', async () => {
    await createRepoStore(testDb()).putMany([storedRepo(9001, starredBy('run-0'))]);
    server.use(starredHandler(starredItemsJson(250)), userReposHandler([]));
    failOnce('/user/starred', 2, () => HttpResponse.error());
    const checked = starCheck();

    const interrupted = await runFullSync(syncDeps(testDb()));

    expect(interrupted.status).toBe('failed');
    expect((await stored(9001))?.sources.starred).toBe(true);
    expect(checked()).toEqual([]);

    const completed = await resumeSync(syncDeps(testDb()));

    expect(completed.status).toBe('completed');
    expect(checked()).toEqual(['example-user/repo-9001']);
    expect(await stored(9001)).toMatchObject({ status: 'gone', sources: { starred: false } });
  });

  it('keeps a stored repository whose list item failed validation: the run saw its id', async () => {
    await createRepoStore(testDb()).putMany([storedRepo(2, starredBy('run-0'))]);
    const items = starredItemsJson(3).map((item) =>
      item.repo.id === 2 ? { ...item, repo: { ...item.repo, topics: null } } : item,
    );
    server.use(starredHandler(items), userReposHandler([]));
    const checked = starCheck();

    const result = await runFullSync(syncDeps(testDb()));

    expect(result.status).toBe('completed');
    expect(checked()).toEqual([]);
    expect(await stored(2)).toEqual(storedRepo(2, starredBy('run-1')));
  });

  it('removes nothing unchecked after a run that skipped an item without a readable id', async () => {
    const owned = { sources: { starred: false, owned: true }, starredAt: null } as const;
    await createRepoStore(testDb()).putMany([
      storedRepo(2, { ...owned, seen: { starredRunId: null, ownedRunId: 'run-0' } }),
    ]);
    server.use(
      starredHandler([]),
      userReposHandler([restRepoJson(1), { ...restRepoJson(3), id: 'not-a-number' }]),
    );

    const result = await runFullSync(syncDeps(testDb()));

    expect(result.status).toBe('completed');
    expect(await stored(2)).toMatchObject({
      status: 'active',
      sources: { owned: true },
      seen: { ownedRunId: 'run-0' },
    });
  });

  it('remembers a skipped item across a resume of the same run', async () => {
    await createRepoStore(testDb()).putMany([storedRepo(9001, starredBy('run-0'))]);
    const items = starredItemsJson(150).map((item, index) =>
      index === 5 ? { ...item, repo: { ...item.repo, id: null } } : item,
    );
    server.use(starredHandler(items), userReposHandler([]));
    failOnce('/user/starred', 2, () => HttpResponse.error());

    await runFullSync(syncDeps(testDb(), { verifyLimit: 0 }));
    const resumed = await resumeSync(syncDeps(testDb(), { verifyLimit: 0 }));

    expect(resumed.status).toBe('completed');
    expect(await stored(9001)).toEqual(storedRepo(9001, starredBy('run-0')));
  });

  it('keeps a saved repository and one with a note through a full sync, with no probe passed', async () => {
    const expired = new Date(SYNC_NOW - GONE_RETENTION_MS - 1).toISOString();
    await createSavedStore(testDb()).save({
      repoId: 9200,
      nodeId: null,
      fullName: 'example-user/repo-9200',
    });
    await createRepoStore(testDb()).putMany([
      storedRepo(9200, starredBy('run-0')),
      storedRepo(9300, {
        sources: { starred: false, owned: false },
        starredAt: null,
        status: 'gone',
        goneAt: expired,
      }),
    ]);
    await createNoteStore(testDb()).save(9300, 'keep this one');
    server.use(starredHandler(starredItemsJson(1)), userReposHandler([]));
    starCheck();

    const result = await runFullSync(syncDeps(testDb()));

    expect(result.status).toBe('completed');
    expect(await stored(9200)).toMatchObject({ status: 'active', sources: { starred: false } });
    expect(await stored(9300)).toMatchObject({ status: 'gone' });
  });

  it('purges gone repositories when a full sync completes', async () => {
    await createRepoStore(testDb()).putMany([
      storedRepo(9100, {
        status: 'gone',
        goneAt: new Date(SYNC_NOW - GONE_RETENTION_MS - 1).toISOString(),
        sources: { starred: false, owned: false },
        starredAt: null,
      }),
    ]);
    server.use(starredHandler(starredItemsJson(1)), userReposHandler([restRepoJson(900)]));

    await runFullSync(syncDeps(testDb()));

    expect(await stored(9100)).toBeNull();
    expect((await createRepoStore(testDb()).findAll()).map((repo) => repo.id)).toEqual([1, 900]);
  });
});
