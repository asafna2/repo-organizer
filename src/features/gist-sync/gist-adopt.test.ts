import { describe, expect, it, vi } from 'vitest';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import { setupGistServer, type GistServer } from '../../../tests/support/gist-server';
import { testDevice, type TestDevice } from '../../../tests/support/gist-sync';
import { folder, meta, note, tag } from '../../../tests/support/sync-data';
import { GIST_DESCRIPTION } from '@/features/github-api/gist-api';
import { enableGistSync, restoreFromGist } from './gist-enable';
import { META_FILE } from './gist-payload';
import { INITIAL_GIST_STATE, loadGistState } from './gist-state-store';
import { RESTORING_KEY } from './restoring-marker';

// D62, review F1: "Restore everything" asks the background to take the backup gist in. It runs
// only on a device that does not sync and holds no record at all, and only joins a sync gist
// that exists, exactly as the enable button joins one: it never creates a gist, so it needs no
// acknowledgement of the "a secret gist is not private" warning.

async function restoring(): Promise<unknown> {
  return (await fakeBrowser.storage.local.get([RESTORING_KEY]))[RESTORING_KEY];
}

async function backedUp(): Promise<{ readonly server: GistServer; readonly a: TestDevice }> {
  const server = setupGistServer();
  const a = testDevice('device-a');
  await a.db.tags.bulkPut([tag('t-1', 'React'), tag('t-2', 'Vue')]);
  await a.db.notes.put(note(1, 'Keep me'));
  await a.db.folders.put(folder('f-1', 'Work'));
  expect((await enableGistSync(a.deps)).status).toBe('synced');
  return { server, a };
}

describe('restoreFromGist', () => {
  it('takes the backup gist in, as the enable button joins one', async () => {
    const { server } = await backedUp();
    const made = server.calls('POST /gists');
    const b = testDevice('device-b', 30);

    const outcome = await restoreFromGist(b.deps);

    expect(outcome.status).toBe('synced');
    expect((await b.db.tags.toArray()).map((row) => row.name).toSorted()).toEqual(['React', 'Vue']);
    expect(await loadGistState(b.db)).toMatchObject({ enabled: true, gistId: server.ids()[0] });
    expect(server.calls('POST /gists')).toBe(made);
    expect(await b.db.gistBackups.count()).toBe(0);
  });

  it('refuses while the sync is on here, and asks GitHub nothing', async () => {
    const { server, a } = await backedUp();
    const listed = server.calls('GET /gists');

    expect(await restoreFromGist(a.deps)).toEqual({ status: 'refused', reason: 'sync-on' });
    expect(server.calls('GET /gists')).toBe(listed);
  });

  it('refuses a device that holds any record, a tombstone too, and asks GitHub nothing', async () => {
    const { server } = await backedUp();
    const b = testDevice('device-b', 30);
    await b.db.tags.put(tag('t-9', 'Gone', meta(0, 'device-b', true)));
    const listed = server.calls('GET /gists');

    expect(await restoreFromGist(b.deps)).toEqual({ status: 'refused', reason: 'not-empty' });
    expect(server.calls('GET /gists')).toBe(listed);
    expect(await loadGistState(b.db)).toMatchObject({ enabled: false });
  });

  it('refuses when the account has no sync gist, and creates none', async () => {
    const server = setupGistServer();
    const b = testDevice('device-b');

    expect(await restoreFromGist(b.deps)).toEqual({ status: 'refused', reason: 'no-gist' });
    expect(server.ids()).toEqual([]);
    expect(server.calls('POST /gists')).toBe(0);
    expect(await loadGistState(b.db)).toEqual(INITIAL_GIST_STATE);
  });

  it('refuses a public gist, as the enable button does', async () => {
    const server = setupGistServer();
    server.seed({ description: GIST_DESCRIPTION, files: { [META_FILE]: '{}' }, isPublic: true });
    const b = testDevice('device-b');

    expect(await restoreFromGist(b.deps)).toMatchObject({
      status: 'failed',
      error: { code: 'public' },
    });
    expect(await loadGistState(b.db)).toMatchObject({ enabled: false });
  });

  it('leaves the sync off with the reason when GitHub cannot list the gists', async () => {
    const server = setupGistServer();
    server.failWith(500);
    const b = testDevice('device-b');

    expect(await restoreFromGist(b.deps)).toMatchObject({ status: 'failed' });
    expect(await loadGistState(b.db)).toMatchObject({ enabled: false });
    expect((await loadGistState(b.db)).lastError).not.toBeNull();
  });

  it('leaves the sync off with the reason kept after an unexpected error', async () => {
    const server = setupGistServer();
    const b = testDevice('device-b');
    vi.spyOn(b.db.tags, 'limit').mockImplementation(() => {
      throw new Error('Broken');
    });

    const outcome = await restoreFromGist(b.deps);

    expect(outcome.status === 'failed' ? outcome.error.messageKey : null).toBe(
      'errors.gist.unexpected',
    );
    expect(await loadGistState(b.db)).toMatchObject({ enabled: false });
    expect(server.calls('GET /gists')).toBe(0);
  });

  it('leaves the sync off when the first sync with the gist fails', async () => {
    const { server } = await backedUp();
    server.onRequest('GET /gists/:id', () => {
      server.failWith(500);
    });
    const b = testDevice('device-b', 30);

    expect((await restoreFromGist(b.deps)).status).toBe('failed');
    expect(await loadGistState(b.db)).toMatchObject({ enabled: false });
    expect(await b.db.tags.count()).toBe(0);
  });
});

// Review round 2 M1: the first sync saves the gist's records here before it writes to GitHub. A
// write that fails leaves them, with the sync off; the marker of the restore lets it run again.
describe('restoreFromGist after it stopped halfway', () => {
  it('finishes on the retry once the write to GitHub failed after the records came in', async () => {
    const { server } = await backedUp();
    const [id] = server.ids();
    const b = testDevice('device-b', 30);
    server.onRequest('PATCH /gists/:id', () => {
      server.failWith(500);
    });

    const first = await restoreFromGist(b.deps);

    expect(first.status).toBe('failed');
    expect(await b.db.tags.count()).toBe(2);
    expect(await loadGistState(b.db)).toMatchObject({ enabled: false });
    expect(await restoring()).toEqual({ gistId: id });

    server.onRequest('PATCH /gists/:id', null);
    server.failWith(null);
    const again = await restoreFromGist(b.deps);

    expect(again.status).toBe('synced');
    expect(await loadGistState(b.db)).toMatchObject({ enabled: true, gistId: id });
    expect(await restoring()).toBeUndefined();
  });

  it('forgets the marker when the restore stopped before any record came in', async () => {
    const { server } = await backedUp();
    const b = testDevice('device-b', 30);
    server.onRequest('GET /gists/:id', () => {
      server.failWith(500);
    });

    expect((await restoreFromGist(b.deps)).status).toBe('failed');

    expect(await b.db.tags.count()).toBe(0);
    expect(await restoring()).toBeUndefined();
  });

  it('still refuses the records of another gist', async () => {
    await backedUp();
    const b = testDevice('device-b', 30);
    await b.db.tags.put(tag('t-9', 'Mine'));
    await fakeBrowser.storage.local.set({ [RESTORING_KEY]: { gistId: 'other1' } });

    expect(await restoreFromGist(b.deps)).toEqual({ status: 'refused', reason: 'not-empty' });
  });

  it('is forgotten once an enable synced', async () => {
    setupGistServer();
    const a = testDevice('device-a');
    await a.db.tags.put(tag('t-1', 'React'));
    await fakeBrowser.storage.local.set({ [RESTORING_KEY]: { gistId: 'other1' } });

    expect((await enableGistSync(a.deps)).status).toBe('synced');

    expect(await restoring()).toBeUndefined();
  });
});
