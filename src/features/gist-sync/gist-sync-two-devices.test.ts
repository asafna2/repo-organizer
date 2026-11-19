// T8.10, T8.13, T8.14, T8.15 (PRD 3.7; Phase 8 acceptance): two devices, each with its own
// database, against one mock Gist server. Edits on both sides converge, deletions spread, parallel
// edits of one note lose no text, parallel link adds both stay, parallel folder moves leave no
// cycle, orphan or level 5, a repository saved on one device shows as saved on the other, the
// payload holds no private repository name, and an import batch's pending stars run only on the
// device it started on.
import { describe, expect, it } from 'vitest';
import { sampleRepo } from '../../../tests/fixtures/repos';
import { setupGistServer } from '../../../tests/support/gist-server';
import { testDevice, type TestDevice } from '../../../tests/support/gist-sync';
import { at, batch, followUp, meta } from '../../../tests/support/sync-data';
import { findTreeIssue } from '@/features/folders/folder-tree';
import { createFolderItemStore } from '@/features/folders/folder-item-store';
import { createFolderStore } from '@/features/folders/folder-store';
import { createLinkStore } from '@/features/links/link-store';
import { createNoteStore } from '@/features/notes/note-store';
import { createImportBatchStore } from '@/features/owners/import-batch-store';
import { undoBlockOf } from '@/features/owners/undo-import';
import { createSavedStore } from '@/features/saved/saved-store';
import { createRepoTagStore } from '@/features/tags/repo-tag-store';
import { createTagStore } from '@/features/tags/tag-store';
import { enableGistSync } from './gist-enable';
import { runGistSync } from './gist-sync';
import { readLocalSyncData } from './local-data';
import { SYNC_COLLECTIONS } from './sync-data';

function stores(device: TestDevice) {
  const deps = { meta: device.deps.meta };
  return {
    tags: createTagStore(device.db, deps),
    repoTags: createRepoTagStore(device.db, deps),
    notes: createNoteStore(device.db, deps),
    folders: createFolderStore(device.db, deps),
    items: createFolderItemStore(device.db, deps),
    links: createLinkStore(device.db, deps),
    saved: createSavedStore(device.db, deps),
  };
}

function idOf(result: { success: boolean; data?: { readonly id: string } }): string {
  return result.success && result.data !== undefined ? result.data.id : '';
}

async function pair() {
  const server = setupGistServer();
  const a = testDevice('device-a');
  const b = testDevice('device-b');
  await enableGistSync(a.deps);
  await enableGistSync(b.deps);
  return { server, a, b };
}

/** A, then B, then A: enough for every edit to reach both. */
async function roundTrip(a: TestDevice, b: TestDevice): Promise<void> {
  for (const device of [a, b, a]) {
    device.clock.advance(60_000);
    const outcome = await runGistSync(device.deps);
    expect(outcome.status).toBe('synced');
  }
}

/** The user data of a device, without the names only it can see. */
async function userData(device: TestDevice) {
  const data = await readLocalSyncData(device.db, {});
  return Object.fromEntries(SYNC_COLLECTIONS.map((collection) => [collection, data[collection]]));
}

function gistText(server: ReturnType<typeof setupGistServer>): string {
  const [id = ''] = server.ids();
  return [...(server.files(id)?.values() ?? [])].join('\n');
}

describe('two devices against one gist', () => {
  it('converge after edits on both sides, and deletions spread', async () => {
    const { a, b } = await pair();
    const onA = stores(a);
    const onB = stores(b);
    const react = idOf(await onA.tags.create('React'));
    await onA.repoTags.add(1, react);
    await onA.notes.save(1, 'Read the docs');
    await onB.notes.save(2, 'Try the CLI');
    const work = idOf(await onB.folders.create({ name: 'Work' }));
    await onB.items.add(work, 2);
    await a.db.followUps.put(followUp(3, meta(9, 'device-a')));
    await roundTrip(a, b);

    await onB.repoTags.remove(1, react);
    await onA.notes.save(2, '');
    await roundTrip(a, b);

    expect(await userData(a)).toEqual(await userData(b));
    expect((await onB.notes.get(1))?.body).toBe('Read the docs');
    expect(await onB.notes.get(2)).toBeNull();
    expect((await b.db.followUps.get(3))?.dueAt).toBe(followUp(3).dueAt);
    expect((await a.db.repoTags.toArray()).map((t) => t.deletedAt !== null)).toEqual([true]);
    expect((await a.db.folderItems.toArray()).map((i) => [i.folderId, i.repoId])).toEqual([
      [work, 2],
    ]);
  });

  it('keep parallel link adds of one repository, one of a repeated URL, in one order', async () => {
    const { a, b } = await pair();
    await stores(a).links.add({ repoId: 7 }, { url: 'docs.example.com/guide' });
    await stores(a).links.add({ repoId: 7 }, { url: 'example.com/same' });
    await stores(b).links.add({ repoId: 7 }, { url: 'chat.example.com/thread' });
    await stores(b).links.add({ repoId: 7 }, { url: 'example.com/same' });

    await roundTrip(a, b);
    const live = async (device: TestDevice) =>
      (await device.db.links.toArray())
        .filter((l) => l.deletedAt === null)
        .toSorted((x, y) => x.position - y.position || (x.id < y.id ? -1 : 1))
        .map((l) => l.url);

    expect(await live(a)).toHaveLength(3);
    expect(await live(a)).toEqual(await live(b));
    expect(await userData(a)).toEqual(await userData(b));
  });

  it('leave no cycle, orphan or level 5 after parallel moves and a deletion', async () => {
    const { a, b } = await pair();
    const folders = stores(a).folders;
    const x = idOf(await folders.create({ name: 'X' }));
    const y = idOf(await folders.create({ name: 'Y' }));
    const p = idOf(await folders.create({ name: 'Parent' }));
    await roundTrip(a, b);

    await folders.move(x, y);
    b.clock.advance(5_000);
    await stores(b).folders.move(y, x);
    await stores(b).folders.create({ name: 'Child', parentId: p });
    await folders.remove(p);
    await roundTrip(a, b);

    const tree = await a.db.folders.toArray();
    expect(findTreeIssue(tree)).toBeNull();
    expect(findTreeIssue(await b.db.folders.toArray())).toBeNull();
    expect(tree.find((f) => f.name === 'Child')?.parentId).toBeNull();
    expect(await userData(a)).toEqual(await userData(b));
  });

  it('bring a saved repository to the other device, without a private name in the gist', async () => {
    const { server, a, b } = await pair();
    // Saved only: no star and not owned, as the saved store requires (FR-19).
    const savedOnly = { sources: { starred: false, owned: false }, starredAt: null };
    const kept = sampleRepo({ id: 31, fullName: 'example-org/kept', ...savedOnly });
    const secret = sampleRepo({
      id: 32,
      fullName: 'example-user/secret-plans',
      isPrivate: true,
      ...savedOnly,
    });
    await a.db.repos.bulkPut([kept, secret]);
    // B knows the private repository from its own sync; it has no row of the public one yet.
    await b.db.repos.put(secret);
    await stores(a).saved.save({ repoId: 31, nodeId: null, fullName: 'example-org/kept' });
    await stores(a).saved.save({ repoId: 32, nodeId: null, fullName: 'example-user/secret-plans' });

    await roundTrip(a, b);
    const onB = await b.db.savedRepos.toArray();

    expect(onB.map((s) => [s.repoId, s.fullName])).toEqual([
      [31, 'example-org/kept'],
      [32, 'example-user/secret-plans'],
    ]);
    expect(gistText(server)).toContain('example-org/kept');
    expect(gistText(server)).not.toContain('secret-plans');
  });

  it('keep stamps monotonic under clock skew: an edit after a sync wins over what it saw', async () => {
    const { a, b } = await pair();
    // B's clock runs two hours ahead of A's.
    b.clock.advance(2 * 60 * 60_000);
    await stores(b).notes.save(5, 'Written on the fast clock');
    await roundTrip(a, b);

    await stores(a).notes.save(5, 'Edited later on the slow clock');
    const edited = await a.db.notes.get(5);
    await roundTrip(a, b);

    expect(Date.parse(edited?.updatedAt ?? '')).toBeGreaterThan(Date.parse(at(10 + 120)));
    expect((await stores(b).notes.get(5))?.body).toBe('Edited later on the slow clock');
    expect(await a.db.noteConflicts.count()).toBe(0);
    // B never saw its own text shown back before A's edit came, so it may keep a copy of it.
    expect((await b.db.noteConflicts.toArray()).map((c) => c.body)).not.toContain(
      'Edited later on the slow clock',
    );
  });

  it('keep a private saved repository in the gist until the other device can name it', async () => {
    const { server, a, b } = await pair();
    const secret = sampleRepo({
      id: 33,
      fullName: 'example-user/hidden-tool',
      isPrivate: true,
      sources: { starred: false, owned: false },
      starredAt: null,
    });
    await a.db.repos.put(secret);
    await stores(a).saved.save({ repoId: 33, nodeId: null, fullName: 'example-user/hidden-tool' });
    await roundTrip(a, b);

    expect(await b.db.savedRepos.count()).toBe(0);
    expect(gistText(server)).toContain('"repoId":33');
    await b.db.repos.put(secret);
    await roundTrip(a, b);

    expect((await b.db.savedRepos.get(33))?.fullName).toBe('example-user/hidden-tool');
    expect(gistText(server)).not.toContain('hidden-tool');
  });

  it('run the pending stars of a batch only on its origin device, and undo only there', async () => {
    const { a, b } = await pair();
    const started = batch('batch-1', 'device-a', meta(9, 'device-a'));
    await a.db.importBatches.put(started);
    await roundTrip(a, b);

    const pendingOnA = await createImportBatchStore(a.db, { meta: a.deps.meta }).withPending();
    const pendingOnB = await createImportBatchStore(b.db, { meta: b.deps.meta }).withPending();
    const onB = await b.db.importBatches.get('batch-1');

    expect(pendingOnA.map((x) => x.id)).toEqual(['batch-1']);
    expect(pendingOnB).toEqual([]);
    expect(onB).toEqual(started);
    expect(onB === undefined ? null : undoBlockOf(onB, 'device-b', false)).toBe(
      'errors.ownerImport.otherDevice',
    );
  });
});
