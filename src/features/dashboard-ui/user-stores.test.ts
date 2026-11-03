import { beforeEach, describe, expect, it } from 'vitest';
import { createDb, getDb } from '@/shared/db/db';
import { createUserStores, uiSyncMeta } from './user-stores';

// The dashboard's user data stores share one SyncMetaSource per database, so the stamps of all
// their writes keep increasing together, even within one millisecond (PRD 3.3).

beforeEach(async () => {
  await getDb().tags.clear();
  await getDb().notes.clear();
});

describe('uiSyncMeta', () => {
  it('gives the same source for the same database', () => {
    expect(uiSyncMeta(getDb())).toBe(uiSyncMeta(getDb()));
    expect(uiSyncMeta()).toBe(uiSyncMeta(getDb()));
  });

  it('gives another source for another database', () => {
    const other = createDb('user-stores-other');
    expect(uiSyncMeta(other)).not.toBe(uiSyncMeta(getDb()));
  });
});

describe('createUserStores', () => {
  it('stamps the writes of different stores in increasing order', async () => {
    const stores = createUserStores(getDb());
    const tag = await stores.tags.create('first');
    const note = await stores.notes.save(7, 'second');
    const again = await stores.tags.create('third');
    if (!tag.success || !note.success || note.data === null || !again.success) {
      throw new Error('a write failed');
    }

    expect(note.data.updatedAt > tag.data.updatedAt).toBe(true);
    expect(again.data.updatedAt > note.data.updatedAt).toBe(true);
    expect(note.data.deviceId).toBe(tag.data.deviceId);
  });

  it('works on the database it is given', async () => {
    const stores = createUserStores(getDb());
    await stores.links.add({ repoId: 3 }, { url: 'example.com/doc' });

    expect(stores.db).toBe(getDb());
    expect(await getDb().links.where('repoId').equals(3).count()).toBe(1);
  });
});
