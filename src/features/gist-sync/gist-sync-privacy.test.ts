// Second fix round (re-review N1, N8, N14): the privacy filter runs inside the one function that
// serializes a payload, so no write path can skip it. Tested as an invariant over every write path,
// with the private data present BEFORE the sync is turned on: the create on enable, a join, a push
// and a confirmed run. A private List mapping leaves as a marker, so another device never merges
// the mapped folder away as a twin. Links to private repositories on any GitHub host stay here,
// and the deletion of one that once went out still reaches the other devices.
import { describe, expect, it } from 'vitest';
import { sampleRepo } from '../../../tests/fixtures/repos';
import { setupGistServer, type GistServer } from '../../../tests/support/gist-server';
import { gistText } from '../../../tests/support/gist-payload-access';
import { testDevice, type TestDevice } from '../../../tests/support/gist-sync';
import { folder, meta } from '../../../tests/support/sync-data';
import { createLinkStore } from '@/features/links/link-store';
import { createNoteStore } from '@/features/notes/note-store';
import { enableGistSync } from './gist-enable';
import { isListMarker } from './gist-privacy';
import { loadGistState } from './gist-state-store';
import { allowMassDeletion, runGistSync, type GistSyncOutcome } from './gist-sync';

const SECRET = 'example-user/secret-plans';
const LIST = { listId: 'UL_secret', name: 'Hidden list', isPrivate: true, lastPushedAt: null };
const PRIVATE_URLS = [
  `https://github.com/${SECRET}/pull/3`,
  `https://raw.githubusercontent.com/${SECRET}/main/README.md`,
  `https://api.github.com/repos/${SECRET}/issues`,
  `https://github.dev/${SECRET}`,
];

function synced(outcome: GistSyncOutcome) {
  if (outcome.status !== 'synced') {
    throw new Error(`Expected a sync, got ${JSON.stringify(outcome)}`);
  }
  return outcome;
}

function expectClean(server: GistServer): void {
  const text = gistText(server, server.ids()[0] ?? '');
  expect(text).not.toContain('secret-plans');
  expect(text).not.toContain('Hidden list');
  expect(text).not.toContain('UL_secret');
}

async function privateDevice(): Promise<TestDevice> {
  const a = testDevice('device-a');
  await a.db.repos.put(sampleRepo({ id: 5, fullName: SECRET, isPrivate: true }));
  const links = createLinkStore(a.db, { meta: a.deps.meta });
  for (const url of PRIVATE_URLS) {
    await links.add({ repoId: 7 }, { url });
  }
  await links.add({ repoId: 7 }, { url: 'https://example.com/open' });
  await a.db.folders.put(folder('f-mapped', 'Work', null, meta(5), { githubList: LIST }));
  return a;
}

describe('the privacy filter on every write path', () => {
  it('keeps private names out of the create, the join, a push and a confirmed run', async () => {
    const server = setupGistServer();
    const a = await privateDevice();
    const notesA = createNoteStore(a.db, { meta: a.deps.meta });
    for (let repoId = 1; repoId <= 60; repoId += 1) {
      await notesA.save(repoId, `Note ${String(repoId)}`);
    }

    synced(await enableGistSync(a.deps));
    expectClean(server);
    const b = testDevice('device-b');
    synced(await enableGistSync(b.deps));
    expectClean(server);
    await notesA.save(61, 'A note');
    a.clock.advance(60_000);
    synced(await runGistSync(a.deps));
    expectClean(server);
    const notesB = createNoteStore(b.db, { meta: b.deps.meta });
    for (let repoId = 1; repoId <= 60; repoId += 1) {
      await notesB.save(repoId, '');
    }
    b.clock.advance(120_000);
    synced(await runGistSync(b.deps));
    a.clock.advance(120_000);
    expect(await runGistSync(a.deps)).toMatchObject({ status: 'failed' });
    const token = (await loadGistState(a.db)).massDelete?.token ?? '';
    expect(await allowMassDeletion(a.db, token)).toBe(true);
    await notesA.save(62, 'Pushed by the confirmed run');
    synced(await runGistSync(a.deps));
    expectClean(server);

    expect(gistText(server, server.ids()[0] ?? '')).toContain('Pushed by the confirmed run');
    expect(gistText(server, server.ids()[0] ?? '')).toContain('example.com/open');
    expect(await b.db.links.count()).toBe(1);
  });
});

describe('a private List mapping (re-review N8)', () => {
  it('goes out as a marker, so the mapped folder is never merged away as a twin', async () => {
    const server = setupGistServer();
    const b = testDevice('device-b');
    await b.db.folders.put(folder('f-b-own', 'Work', null, meta(1, 'device-b')));
    synced(await enableGistSync(b.deps));
    const a = await privateDevice();

    synced(await enableGistSync(a.deps));
    b.clock.advance(60_000);
    synced(await runGistSync(b.deps));
    a.clock.advance(60_000);
    synced(await runGistSync(a.deps));
    const onA = await a.db.folders.get('f-mapped');
    const onB = await b.db.folders.get('f-mapped');

    expectClean(server);
    expect(onA).toMatchObject({ deletedAt: null, githubList: LIST });
    expect(onB?.deletedAt).toBeNull();
    expect(isListMarker(onB?.githubList ?? null)).toBe(true);
  });
});

describe('the deletion of a link that went out before (re-review N14)', () => {
  it('reaches the other device as a tombstone without the private address', async () => {
    const server = setupGistServer();
    const b = testDevice('device-b');
    const linksB = createLinkStore(b.db, { meta: b.deps.meta });
    const added = await linksB.add({ repoId: 7 }, { url: `https://github.com/${SECRET}` });
    const id = added.success ? added.data.id : '';
    synced(await enableGistSync(b.deps));
    const a = testDevice('device-a');
    await a.db.repos.put(sampleRepo({ id: 5, fullName: SECRET, isPrivate: true }));
    synced(await enableGistSync(a.deps));

    a.clock.advance(60_000);
    await createLinkStore(a.db, { meta: a.deps.meta }).remove(id);
    synced(await runGistSync(a.deps));
    b.clock.advance(120_000);
    synced(await runGistSync(b.deps));

    expect((await b.db.links.get(id))?.deletedAt).not.toBeNull();
    expectClean(server);
  });
});
