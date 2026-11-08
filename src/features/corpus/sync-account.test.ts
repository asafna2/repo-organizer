import { describe, expect, it } from 'vitest';
import {
  SYNC_NOW_ISO,
  loadStates,
  seedState,
  setupTestDb,
} from '../../../tests/support/corpus-sync';
import { serveCorpus, testScheduler } from '../../../tests/support/sync-scheduler';
import { initialSyncState } from '@/shared/db/schema';

// The sync state belongs to one GitHub account (review L9): a token of another account must not
// reuse its high-water mark, or older stars of the new account would be skipped.
const testDb = setupTestDb();

const fullDone = {
  ...initialSyncState('starred'),
  lastFullAt: SYNC_NOW_ISO,
  lastSuccessAt: SYNC_NOW_ISO,
  highWaterMark: '2026-10-31T00:00:00Z',
};

async function runIncremental(login: string | null): Promise<void> {
  const scheduled = testScheduler(testDb(), { getLogin: () => Promise.resolve(login) });
  const started = await scheduled.start('incremental');
  await (started.status === 'started' ? started.done : null);
}

async function storedAccount(): Promise<unknown> {
  return (await testDb().meta.get('syncAccount' as never))?.value;
}

describe('the account a sync state belongs to', () => {
  it('starts afresh with a full sync when the token belongs to another account', async () => {
    const requests = serveCorpus();
    await seedState(testDb(), fullDone);
    await runIncremental('example-user');

    await runIncremental('example-org');

    expect(requests.owned()).toEqual([1]);
    expect((await loadStates(testDb())).starred).toMatchObject({ lastFullAt: SYNC_NOW_ISO });
    expect(await storedAccount()).toBe('example-org');
  });

  it('keeps the state while the account stays the same', async () => {
    const requests = serveCorpus();
    await seedState(testDb(), fullDone);

    await runIncremental('example-user');
    await runIncremental('example-user');

    expect(requests.owned()).toEqual([]);
    expect(await storedAccount()).toBe('example-user');
  });

  it('changes nothing while no verified profile is stored', async () => {
    const requests = serveCorpus();
    await seedState(testDb(), fullDone);

    await runIncremental(null);

    expect(requests.owned()).toEqual([]);
    expect(await storedAccount()).toBeUndefined();
  });
});
