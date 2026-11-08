import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createDb, type RepoOrganizerDb } from '@/shared/db/db';
import { initialSyncState } from '@/shared/db/schema';
import type { SyncState } from '@/shared/db/types';
import { createLogger } from '@/shared/logger';
import { createSyncStateStore } from './sync-state-store';

let db: RepoOrganizerDb;

beforeEach(() => {
  db = createDb(`test-${crypto.randomUUID()}`);
});

afterEach(async () => {
  await db.delete();
});

const running: SyncState = {
  ...initialSyncState('starred'),
  phase: 'running',
  mode: 'full',
  runId: 'run-1',
  nextUrl: 'https://api.example.test/user/starred?page=2',
  checkpointAt: '2026-11-03T10:00:00Z',
};

describe('createSyncStateStore', () => {
  it('loads the initial state of a source that never ran', async () => {
    const store = createSyncStateStore(db);

    expect(await store.load('starred')).toEqual(initialSyncState('starred'));
  });

  it('saves a state and loads it back', async () => {
    const store = createSyncStateStore(db);

    expect(await store.save(running)).toEqual(running);
    expect(await store.load('starred')).toEqual(running);
  });

  it('loads several sources in the order asked', async () => {
    const store = createSyncStateStore(db);
    await store.save(running);

    expect(await store.loadMany(['owned', 'starred'])).toEqual([
      initialSyncState('owned'),
      running,
    ]);
  });

  it('refuses to save an invalid state and keeps the stored one', async () => {
    const store = createSyncStateStore(db);
    await store.save(running);
    const invalid = { ...running, phase: 'paused' } as unknown as SyncState;

    await expect(store.save(invalid)).rejects.toThrow();
    expect(await store.load('starred')).toEqual(running);
  });

  it('reads a damaged row as the initial state and logs the key only', async () => {
    const log = createLogger({ dev: false });
    const store = createSyncStateStore(db, log);
    await db.syncState.put({ ...running, nextUrl: 42 } as unknown as SyncState);

    expect(await store.load('starred')).toEqual(initialSyncState('starred'));
    expect(log.entries()).toHaveLength(1);
    expect(log.entries()[0]).toMatchObject({ level: 'warn', context: { key: 'starred' } });
    expect(JSON.stringify(log.entries())).not.toContain('example.test');
  });
});
