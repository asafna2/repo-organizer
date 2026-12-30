import { describe, expect, it } from 'vitest';
import { createRepoStore } from '@/features/corpus/repo-store';
import { createUserStores } from '@/features/dashboard-ui/user-stores';
import { err } from '@/shared/result';
import { isLive } from '@/shared/sync-meta/sync-meta';
import { repoFields, storedRepo } from '../../../tests/fixtures/corpus';
import { setupTestDb } from '../../../tests/support/corpus-sync';
import type { RepoCheck } from './github-check';
import { applyTagImport, undoTagImport } from './tag-import-apply';
import { planLinks, planNote, planTagImport, type ImportStores } from './tag-import-plan';
import type { TagFile } from './tag-file-schema';

const testDb = setupTestDb();

const GODOT = repoFields({ id: 101, nodeId: 'R_101', fullName: 'godotengine/godot' });
const OLLAMA = storedRepo(102, { fullName: 'ollama/ollama' });

const FILE: TagFile = {
  format: 'repo-organizer-tag',
  schemaVersion: 1,
  exportedAt: '2026-12-30T10:00:00.000Z',
  tag: { name: 'AI Game Studio', color: 'sky' },
  repos: [
    {
      name: 'godotengine/godot',
      note: 'Our engine.',
      links: [{ url: 'https://docs.godotengine.org/en/stable/', title: 'Godot docs' }],
    },
    {
      name: 'ollama/ollama',
      note: 'Runs the model.',
      links: [
        { url: 'https://ollama.com/library', title: 'Model library' },
        { url: 'https://ollama.com/blog', title: 'Blog' },
      ],
    },
    { name: 'gone/away' },
  ],
};

const CHECKS = new Map<string, RepoCheck>([
  ['godotengine/godot', { kind: 'found', repo: GODOT }],
  ['ollama/ollama', { kind: 'found', repo: OLLAMA }],
  ['gone/away', { kind: 'missing' }],
]);

/** The library before the import: ollama, with a note and a link of the person's own. */
async function library(): Promise<ImportStores> {
  const stores = createUserStores(testDb());
  await createRepoStore(testDb()).putMany([OLLAMA]);
  await stores.notes.save(102, 'Mine.');
  await stores.links.add({ repoId: 102 }, { url: 'https://ollama.com/library', title: 'Models' });
  return stores;
}

async function imported(stores: ImportStores, name = 'AI Game Studio') {
  const plan = await planTagImport(stores, FILE, CHECKS);
  const done = await applyTagImport(stores, { name, color: 'sky', items: plan.items });
  if (!done.success) {
    throw new Error(done.error.messageKey);
  }
  return done.data;
}

async function tagsOf(stores: ImportStores, repoId: number) {
  return (await stores.repoTags.listByRepo(repoId)).map((each) => each.tagId);
}

describe('planNote and planLinks', () => {
  it('puts the file note in, under the person note, or leaves it', () => {
    expect(planNote(null, 'New.')).toEqual({ step: 'add', body: 'New.' });
    expect(planNote('Mine.', 'New.')).toEqual({ step: 'under', body: 'Mine.\n\nNew.' });
    expect(planNote('Mine.\n\nNew.', 'New.')).toEqual({ step: 'same', body: null });
    expect(planNote('m'.repeat(19_999), 'New.')).toEqual({ step: 'too-long', body: null });
    expect(planNote('Mine.', '  ')).toEqual({ step: 'none', body: null });
  });

  it('adds a link once, never one the repository has, up to its limit', () => {
    const link = (url: string) => ({ url, title: '' });
    const plan = planLinks(
      ['https://a.example/'],
      [link('https://a.example'), link('b.example'), link('https://b.example/')],
    );
    expect(plan).toEqual({ add: [link('b.example')], skipped: 2 });
    const full = Array.from({ length: 49 }, (_, index) => `https://x.example/${String(index)}`);
    expect(planLinks(full, [link('https://y.example/'), link('https://z.example/')]).skipped).toBe(
      1,
    );
  });
});

describe('planTagImport', () => {
  it('says what happens to each repository, and which GitHub did not find', async () => {
    const plan = await planTagImport(await library(), FILE, CHECKS);

    expect(plan.missing).toEqual(['gone/away']);
    expect(plan.items.map((item) => [item.repo.fullName, item.fresh, item.notePlan.step])).toEqual([
      ['godotengine/godot', true, 'add'],
      ['ollama/ollama', false, 'under'],
    ]);
    expect(plan.items[1]?.linkPlan).toEqual({
      add: [{ url: 'https://ollama.com/blog', title: 'Blog' }],
      skipped: 1,
    });
  });
});

describe('applyTagImport', () => {
  it('saves the new repositories, tags all, and adds the notes and links', async () => {
    const stores = await library();

    const done = await imported(stores);

    expect(done.tag).toMatchObject({ name: 'AI Game Studio', color: 'sky' });
    expect(done.repos).toBe(2);
    expect(await stores.saved.get(101)).toMatchObject({ fullName: 'godotengine/godot' });
    expect(await testDb().repos.get(101)).toMatchObject({
      status: 'active',
      fullName: 'godotengine/godot',
    });
    expect(await tagsOf(stores, 101)).toEqual([done.tag.id]);
    expect(await tagsOf(stores, 102)).toEqual([done.tag.id]);
    expect((await stores.notes.get(101))?.body).toBe('Our engine.');
    expect((await stores.notes.get(102))?.body).toBe('Mine.\n\nRuns the model.');
    const ollamaLinks = await stores.links.listByOwner({ repoId: 102 });
    expect(ollamaLinks.map((link) => link.url)).toEqual([
      'https://ollama.com/library',
      'https://ollama.com/blog',
    ]);
    expect(done.record).toMatchObject({ createdTag: true, saved: [101], tagged: [101, 102] });
    expect(done.record.links).toHaveLength(2);
  });

  it('joins a tag of that name in any case, and leaves a repository that has it as it is', async () => {
    const stores = await library();
    const mine = await stores.tags.create('ai game studio');
    const tagId = mine.success ? mine.data.id : '';
    await stores.repoTags.add(102, tagId);

    const done = await imported(stores, 'AI GAME STUDIO');

    expect(done.tag.id).toBe(tagId);
    expect(done.record).toMatchObject({ createdTag: false, tagged: [101] });
  });

  it('takes back what came before a write that fails', async () => {
    const stores = await library();
    const failing: ImportStores = {
      ...stores,
      links: {
        ...stores.links,
        add: () =>
          Promise.resolve(
            err({ code: 'storage' as const, messageKey: 'errors.userData.storage' as const }),
          ),
      },
    };
    const plan = await planTagImport(failing, FILE, CHECKS);

    const done = await applyTagImport(failing, {
      name: 'AI Game Studio',
      color: null,
      items: plan.items,
    });

    expect(done).toEqual({ success: false, error: { messageKey: 'errors.userData.storage' } });
    expect(await stores.saved.get(101)).toBeNull();
    expect(await stores.tags.list()).toEqual([]);
    expect(await stores.notes.get(101)).toBeNull();
  });

  it('takes back what came before a read that throws (a closed database)', async () => {
    const stores = await library();
    const plan = await planTagImport(stores, FILE, CHECKS);
    const throwing: ImportStores = {
      ...stores,
      links: { ...stores.links, listByOwner: () => Promise.reject(new Error('closed')) },
    };

    const done = await applyTagImport(throwing, {
      name: 'AI Game Studio',
      color: null,
      items: plan.items,
    });

    expect(done).toEqual({ success: false, error: { messageKey: 'errors.userData.storage' } });
    expect(await stores.saved.get(101)).toBeNull();
    expect(await stores.tags.list()).toEqual([]);
    expect(await stores.notes.get(101)).toBeNull();
    expect((await stores.notes.get(102))?.body).toBe('Mine.');
  });
});

describe('undoTagImport', () => {
  it('takes back exactly what the import did', async () => {
    const stores = await library();
    const done = await imported(stores);

    expect(await undoTagImport(stores, done.record)).toEqual({
      failed: 0,
      keptNotes: 0,
      tagKept: false,
    });

    expect(await stores.saved.get(101)).toBeNull();
    expect(await stores.tags.list()).toEqual([]);
    expect(await tagsOf(stores, 102)).toEqual([]);
    expect(await stores.notes.get(101)).toBeNull();
    expect((await stores.notes.get(102))?.body).toBe('Mine.');
    const links = (await testDb().links.toArray()).filter(isLive);
    expect(links.map((link) => link.url)).toEqual(['https://ollama.com/library']);
  });

  it('keeps a tag the import joined', async () => {
    const stores = await library();
    await stores.tags.create('AI Game Studio');
    const done = await imported(stores);

    await undoTagImport(stores, done.record);

    expect((await stores.tags.list()).map((tag) => tag.name)).toEqual(['AI Game Studio']);
  });
});

describe('undoTagImport takes back no more than the import did (review, 2026-12-30)', () => {
  it('leaves a note changed after the import as it is, and says so', async () => {
    const stores = await library();
    const done = await imported(stores);
    await stores.notes.save(102, 'Mine.\n\nRuns the model.\n\nAnd my own line after it.');

    const outcome = await undoTagImport(stores, done.record);

    expect(outcome).toEqual({ failed: 0, keptNotes: 1, tagKept: false });
    expect((await stores.notes.get(102))?.body).toBe(
      'Mine.\n\nRuns the model.\n\nAnd my own line after it.',
    );
    expect(await stores.notes.get(101)).toBeNull();
  });

  it('keeps the tag the import made when another repository has it by now', async () => {
    const stores = await library();
    const done = await imported(stores);
    await createRepoStore(testDb()).putMany([storedRepo(103, { fullName: 'me/mine' })]);
    await stores.repoTags.add(103, done.tag.id, 'manual');

    const outcome = await undoTagImport(stores, done.record);

    expect(outcome).toEqual({ failed: 0, keptNotes: 0, tagKept: true });
    expect(await tagsOf(stores, 103)).toEqual([done.tag.id]);
    expect(await tagsOf(stores, 102)).toEqual([]);
    expect((await stores.tags.list()).map((tag) => tag.name)).toEqual(['AI Game Studio']);
  });

  it('counts a link already deleted by hand as taken back', async () => {
    const stores = await library();
    const done = await imported(stores);
    const [first] = done.record.links;
    await stores.links.remove(first ?? '');

    expect((await undoTagImport(stores, done.record)).failed).toBe(0);
  });
});
