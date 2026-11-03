import { beforeEach, describe, expect, it } from 'vitest';
import { createUserStores } from '@/features/dashboard-ui/user-stores';
import { getDb } from '@/shared/db/db';
import { saveCapture, undoCapture } from './capture-save';
import type { LinkStore } from './link-store';

// T7.17 (FR-17): the captured tab becomes one link per picked destination, through the link
// store (the one schema, the 50-link cap, no URL twice per owner). A destination that refuses
// it is reported with its message, and the others are still saved; undo removes what was added.

let store: LinkStore;
const URL = 'https://docs.google.com/document/d/abc/edit';

beforeEach(async () => {
  await Promise.all([getDb().links.clear(), getDb().folders.clear()]);
  store = createUserStores(getDb()).links;
});

async function urlsOf(repoId: number): Promise<readonly string[]> {
  return (await store.listByOwner({ repoId })).map((link) => link.url);
}

describe('saveCapture', () => {
  it('adds one link with the title to every picked repository', async () => {
    const outcome = await saveCapture(store, { url: URL, title: 'Research' }, [
      { repoId: 1 },
      { repoId: 2 },
    ]);

    expect(outcome.failed).toEqual([]);
    expect(outcome.saved.map((entry) => entry.owner)).toEqual([{ repoId: 1 }, { repoId: 2 }]);
    expect(await urlsOf(1)).toEqual([URL]);
    expect(await urlsOf(2)).toEqual([URL]);
    expect((await store.listByOwner({ repoId: 1 }))[0]?.title).toBe('Research');
  });

  it('reports a destination that already has the link, and saves the others', async () => {
    await store.add({ repoId: 1 }, { url: URL });

    const outcome = await saveCapture(store, { url: URL, title: '' }, [
      { repoId: 1 },
      { repoId: 2 },
    ]);

    expect(outcome.saved.map((entry) => entry.owner)).toEqual([{ repoId: 2 }]);
    expect(outcome.failed).toEqual([
      { owner: { repoId: 1 }, messageKey: 'errors.links.duplicate' },
    ]);
  });

  it('refuses a folder that no longer exists', async () => {
    const outcome = await saveCapture(store, { url: URL, title: '' }, [{ folderId: 'missing' }]);

    expect(outcome.saved).toEqual([]);
    expect(outcome.failed).toEqual([
      { owner: { folderId: 'missing' }, messageKey: 'errors.folders.notFound' },
    ]);
  });
});

describe('undoCapture', () => {
  it('removes the links the save added, and leaves the rest', async () => {
    await store.add({ repoId: 3 }, { url: 'https://example.com/kept' });
    const outcome = await saveCapture(store, { url: URL, title: '' }, [
      { repoId: 3 },
      { repoId: 4 },
    ]);

    const undone = await undoCapture(store, outcome.saved);

    expect(undone.success).toBe(true);
    expect(await urlsOf(3)).toEqual(['https://example.com/kept']);
    expect(await urlsOf(4)).toEqual([]);
  });

  it('reports a link that is already gone', async () => {
    const outcome = await saveCapture(store, { url: URL, title: '' }, [{ repoId: 5 }]);
    await undoCapture(store, outcome.saved);

    const again = await undoCapture(store, outcome.saved);

    expect(again).toEqual({ success: false, error: 'errors.links.notFound' });
  });
});
