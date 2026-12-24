// D62: the look for the backup gist that the restore screens show before anything changes. It
// reads the oldest sync gist like the enable button does and answers what it holds (live records
// only, never their content), when it was saved and how many revisions GitHub keeps, plus whether
// this device already syncs or has data of its own. It writes nothing: no gist, no state row, no
// backup, no record.
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import { sampleRepo } from '../../../tests/fixtures/repos';
import { TEST_API } from '../../../tests/msw/handlers/github-rest';
import { server as msw } from '../../../tests/msw/server';
import { setupGistServer, type GistServer } from '../../../tests/support/gist-server';
import { testDevice, type TestDevice } from '../../../tests/support/gist-sync';
import {
  folder,
  followUp,
  link,
  meta,
  note,
  saved,
  tag,
  tagging,
} from '../../../tests/support/sync-data';
import { createLinkStore } from '@/features/links/link-store';
import { GIST_DESCRIPTION, getGist } from '@/features/github-api/gist-api';
import { probeBackup } from './backup-probe';
import { enableGistSync } from './gist-enable';
import { META_FILE } from './gist-payload';
import { INITIAL_GIST_STATE, loadGistState, saveGistState } from './gist-state-store';
import { runGistSync } from './gist-sync';
import { RESTORING_KEY } from './restoring-marker';
import { SYNCED_ONCE_KEY } from './synced-once';

const gone = (minutes: number) => meta(minutes, 'device-a', true);

/** Device A with data turns the sync on and syncs once more: two revisions. */
async function backedUp(server: GistServer): Promise<TestDevice> {
  const a = testDevice('device-a');
  await a.db.tags.bulkPut([tag('t-1', 'React'), tag('t-2', 'Vue'), tag('t-3', 'Old', gone(1))]);
  await a.db.notes.bulkPut([note(1, 'Keep me'), note(2, '', gone(1))]);
  await a.db.links.put(link('l-1', { repoId: 1 }, 'https://example.com/a'));
  await a.db.folders.bulkPut([folder('f-1', 'Work'), folder('f-2', 'Home'), folder('f-3', 'Play')]);
  await a.db.savedRepos.put({ ...saved(7, 'example-org/tool'), fullName: 'example-org/tool' });
  await a.db.repoTags.bulkPut([tagging(7, 't-1'), tagging(7, 't-2')]);
  await a.db.followUps.put(followUp(7));
  await enableGistSync(a.deps);
  await a.db.tags.put(tag('t-4', 'Rust', meta(2)));
  a.clock.advance(60_000);
  await runGistSync(a.deps);
  expect(server.ids()).toHaveLength(1);
  return a;
}

/** Gist requests that write, and what the probing device keeps about the sync. */
async function writes(server: GistServer, device: TestDevice) {
  return {
    requests: server.calls('POST /gists') + server.calls('PATCH /gists/:id'),
    state: await loadGistState(device.db),
    backups: await device.db.gistBackups.count(),
    tags: await device.db.tags.count(),
  };
}

describe('probeBackup', () => {
  it('finds no backup on an account without a sync gist, and writes nothing', async () => {
    const server = setupGistServer();
    const b = testDevice('device-b');

    const probed = await probeBackup(b.deps);

    expect(probed).toEqual({
      success: true,
      data: { backup: null, syncOn: false, localEmpty: true },
    });
    expect(await writes(server, b)).toEqual({
      requests: 0,
      state: INITIAL_GIST_STATE,
      backups: 0,
      tags: 0,
    });
  });

  it('answers the live counts, the gist page, the save time and the revisions', async () => {
    const server = setupGistServer();
    const a = await backedUp(server);
    const b = testDevice('device-b', 30);
    const before = await writes(server, b);

    const probed = await probeBackup(b.deps);

    expect(probed).toEqual({
      success: true,
      data: {
        backup: {
          gistUrl: `https://gist.github.com/example-user/${server.ids()[0] ?? ''}`,
          savedAt: new Date(a.clock.now()).toISOString(),
          counts: {
            tags: 3,
            notes: 1,
            links: 1,
            savedRepos: 1,
            folders: 3,
            repoTags: 2,
            followUps: 1,
          },
          revisions: 2,
        },
        syncOn: false,
        localEmpty: true,
      },
    });
    expect(await writes(server, b)).toEqual(before);
    expect(server.calls('GET /gists/:id/commits')).toBe(1);
  });

  it('carries no content of the gist', async () => {
    const server = setupGistServer();
    await backedUp(server);

    const probed = await probeBackup(testDevice('device-b', 30).deps);

    expect(JSON.stringify(probed)).not.toMatch(/Keep me|React|Work|example\.com|tool/u);
  });

  it('takes the time GitHub saw the last change when the writer’s clock ran ahead', async () => {
    const server = setupGistServer();
    await backedUp(server);
    const b = testDevice('device-b', 0);
    const gist = await getGist(b.deps.client, server.ids()[0] ?? '');

    const probed = await probeBackup(b.deps);

    expect(gist.success).toBe(true);
    expect(probed.success && probed.data.backup?.savedAt).toBe(
      gist.success ? gist.data.data.updatedAt : 'no gist',
    );
  });

  // Review F5b: a tombstone is this device's own history, so a device with one is not empty.
  it('says whether this device syncs already and whether it holds any record', async () => {
    const server = setupGistServer();
    const a = await backedUp(server);
    const c = testDevice('device-c', 30);
    await c.db.tags.put(tag('t-9', 'Gone', meta(0, 'device-c', true)));
    const d = testDevice('device-d', 30);

    const fromA = await probeBackup(a.deps);
    const fromC = await probeBackup(c.deps);
    const fromD = await probeBackup(d.deps);

    expect(fromA).toMatchObject({ success: true, data: { syncOn: true, localEmpty: false } });
    expect(fromC).toMatchObject({ success: true, data: { syncOn: false, localEmpty: false } });
    expect(fromD).toMatchObject({ success: true, data: { syncOn: false, localEmpty: true } });
  });

  // Review round 2 M1: the records a restore of this gist left when it stopped halfway are the
  // restore's own, while the sync stays off; the records of any other gist are not.
  it('takes a device with the records of a restore of this gist that stopped as empty', async () => {
    const server = setupGistServer();
    await backedUp(server);
    const [id = ''] = server.ids();
    const b = testDevice('device-b', 30);
    await b.db.tags.put(tag('t-1', 'React'));

    await fakeBrowser.storage.local.set({ [RESTORING_KEY]: { gistId: id } });
    const halfway = await probeBackup(b.deps);
    await fakeBrowser.storage.local.set({ [RESTORING_KEY]: { gistId: 'other1' } });
    const another = await probeBackup(b.deps);
    await fakeBrowser.storage.local.set({ [RESTORING_KEY]: { gistId: id } });
    await saveGistState(b.db, { ...INITIAL_GIST_STATE, enabled: true, phase: 'idle', gistId: id });
    const syncing = await probeBackup(b.deps);

    expect(halfway).toMatchObject({ success: true, data: { localEmpty: true } });
    expect(another).toMatchObject({ success: true, data: { localEmpty: false } });
    expect(syncing).toMatchObject({ success: true, data: { syncOn: true, localEmpty: false } });
  });

  it('counts no link that a device marked private: a marker is no link', async () => {
    setupGistServer();
    const b = testDevice('device-b');
    const secret = 'example-user/secret-plans';
    await createLinkStore(b.db, { meta: b.deps.meta }).add(
      { repoId: 7 },
      { url: `https://github.com/${secret}/issues` },
    );
    await enableGistSync(b.deps);
    const a = testDevice('device-a');
    await a.db.repos.put(sampleRepo({ id: 5, fullName: secret, isPrivate: true }));
    await enableGistSync(a.deps);

    const probed = await probeBackup(testDevice('device-c', 30).deps);

    expect(probed.success && probed.data.backup?.counts.links).toBe(0);
  });

  it('gives no revision count when GitHub does not answer it, and still finds the backup', async () => {
    const server = setupGistServer();
    await backedUp(server);
    msw.use(
      http.get(`${TEST_API}/gists/:id/commits`, () =>
        HttpResponse.json({ message: 'Server Error' }, { status: 502 }),
      ),
    );

    const probed = await probeBackup(testDevice('device-b', 30).deps);

    expect(probed.success && probed.data.backup?.revisions).toBeNull();
    expect(probed.success && probed.data.backup?.counts.tags).toBe(3);
  });

  it('refuses a public gist', async () => {
    const server = setupGistServer();
    server.seed({ description: GIST_DESCRIPTION, files: { [META_FILE]: '{}' }, isPublic: true });

    const probed = await probeBackup(testDevice('device-b').deps);

    expect(!probed.success && probed.error.messageKey).toBe('errors.gist.public');
  });

  it.each([
    [403, 'errors.gist.permission'],
    [401, 'errors.gist.tokenRefused'],
    [502, 'errors.github.http'],
  ])('gives GitHub’s %i as %s, and writes nothing', async (status, messageKey) => {
    const server = setupGistServer();
    const b = testDevice('device-b');
    server.failWith(status);

    const probed = await probeBackup(b.deps);

    expect(!probed.success && probed.error.messageKey).toBe(messageKey);
    expect((await writes(server, b)).state).toEqual(INITIAL_GIST_STATE);
  });

  it('gives a gist it cannot read as the payload failure', async () => {
    const server = setupGistServer();
    server.seed({ description: GIST_DESCRIPTION, files: { [META_FILE]: 'not json' } });

    const probed = await probeBackup(testDevice('device-b').deps);

    expect(!probed.success && probed.error.messageKey).toBe('errors.gist.malformed');
  });
});

// Review round 2 L5: a look that finds for certain that nothing waits to be restored (no sync gist
// in a complete listing, or a gist that holds nothing) forgets the synced-once marker, and the
// marker of a restore that stopped halfway with it, so the library stops saying a backup waits.
// A look that failed, or a listing that stopped before its end, forgets nothing.
describe('probeBackup when nothing waits on GitHub', () => {
  async function mark(): Promise<void> {
    await fakeBrowser.storage.local.set({
      [SYNCED_ONCE_KEY]: { login: 'example-user' },
      [RESTORING_KEY]: { gistId: 'abc123' },
    });
  }

  async function markers(): Promise<readonly string[]> {
    const stored = await fakeBrowser.storage.local.get([SYNCED_ONCE_KEY, RESTORING_KEY]);
    return Object.entries(stored)
      .filter(([, value]) => value !== undefined)
      .map(([key]) => key)
      .toSorted();
  }

  it('forgets the markers when a complete listing holds no sync gist', async () => {
    setupGistServer();
    await mark();

    const probed = await probeBackup(testDevice('device-b').deps);

    expect(probed).toMatchObject({ success: true, data: { backup: null } });
    expect(await markers()).toEqual([]);
  });

  it('forgets them when the backup holds nothing', async () => {
    const server = setupGistServer();
    const a = testDevice('device-a');
    await a.db.tags.put(tag('t-1', 'Old', gone(1)));
    await enableGistSync(a.deps);
    expect(server.ids()).toHaveLength(1);
    await mark();

    const probed = await probeBackup(testDevice('device-b', 30).deps);

    expect(probed.success).toBe(true);
    expect(await markers()).toEqual([]);
  });

  it('keeps them for a backup that holds only taggings and follow-ups', async () => {
    const server = setupGistServer();
    const a = testDevice('device-a');
    await a.db.repoTags.put(tagging(7, 't-1'));
    await a.db.followUps.put(followUp(7));
    await enableGistSync(a.deps);
    expect(server.ids()).toHaveLength(1);
    await mark();

    const probed = await probeBackup(testDevice('device-b', 30).deps);

    expect(probed).toMatchObject({
      success: true,
      data: { backup: { counts: { tags: 0, repoTags: 1, followUps: 1 } } },
    });
    expect(await markers()).toEqual([RESTORING_KEY, SYNCED_ONCE_KEY].toSorted());
  });

  it('keeps them when the look failed', async () => {
    const server = setupGistServer();
    server.failWith(500);
    await mark();

    expect((await probeBackup(testDevice('device-b').deps)).success).toBe(false);

    expect(await markers()).toEqual([RESTORING_KEY, SYNCED_ONCE_KEY].toSorted());
  });

  it('keeps them when the listing stopped before its end', async () => {
    setupGistServer();
    msw.use(
      http.get(`${TEST_API}/gists`, ({ request }) => {
        const page = Number(new URL(request.url).searchParams.get('page') ?? '1');
        const next = `<${TEST_API}/gists?per_page=100&page=${String(page + 1)}>; rel="next"`;
        return HttpResponse.json([], { headers: { link: next } });
      }),
    );
    await mark();

    expect(await probeBackup(testDevice('device-b').deps)).toMatchObject({
      success: true,
      data: { backup: null },
    });
    expect(await markers()).toEqual([RESTORING_KEY, SYNCED_ONCE_KEY].toSorted());
  });
});
