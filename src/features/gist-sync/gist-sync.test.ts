// T8.06 (PRD 3.7, R7, R12; fix round): the sync run against a mock Gist server. Enabling is the
// live check of the user's button: it finds the extension's gist or creates a secret one, writes,
// reads back and verifies. A run pulls, merges (a backup of the user data first, when the merge
// writes), writes every part under new names, checks no other meta landed, writes the meta, and
// reads back; when another device wrote in between (before the parts, between parts and meta, or
// between meta and read-back) it merges again, at most three times. A gist whose meta names a
// missing part is recovered from this device on the last try. A file GitHub cut fails cleanly:
// the raw URL is never read.
import { describe, expect, it } from 'vitest';
import { setupGistServer, type GistServerOptions } from '../../../tests/support/gist-server';
import { gistData, gistText, writeAsOtherDevice } from '../../../tests/support/gist-payload-access';
import { testDevice, type TestDevice } from '../../../tests/support/gist-sync';
import { meta, note } from '../../../tests/support/sync-data';
import { createNoteStore } from '@/features/notes/note-store';
import { createTagStore } from '@/features/tags/tag-store';
import { GIST_DESCRIPTION } from '@/features/github-api/gist-api';
import { META_FILE } from './gist-payload';
import { readMeta } from './gist-payload-read';
import { loadGistState } from './gist-state-store';
import { enableGistSync } from './gist-enable';
import { runGistSync, type GistSyncOutcome } from './gist-sync';
import type { SyncData } from './sync-data';

function notes(device: TestDevice) {
  return createNoteStore(device.db, { meta: device.deps.meta });
}

const addNote = (repoId: number, body: string) => (data: SyncData) => ({
  ...data,
  notes: [
    ...data.notes.filter((n) => n.repoId !== repoId),
    note(repoId, body, meta(11, 'device-c')),
  ],
});

function synced(outcome: GistSyncOutcome) {
  if (outcome.status !== 'synced') {
    throw new Error(`Expected a sync, got ${JSON.stringify(outcome)}`);
  }
  return outcome;
}

async function enabledPair(options: GistServerOptions = {}) {
  const server = setupGistServer(options);
  const a = testDevice('device-a');
  const b = testDevice('device-b');
  await notes(a).save(1, 'From A');
  synced(await enableGistSync(a.deps));
  synced(await enableGistSync(b.deps));
  return { server, a, b, id: server.ids()[0] ?? '' };
}

/** Every part file of the gist is named by its meta file: no write was left half done. */
function allNamed(files: ReadonlyMap<string, string>): boolean {
  const metaFile = readMeta(files);
  const named = new Set(metaFile.success ? Object.values(metaFile.data.files).flat() : []);
  return [...files.keys()].every((name) => name === META_FILE || named.has(name));
}

describe('enableGistSync', () => {
  it('creates a secret gist with the local data, reads it back and turns sync on', async () => {
    const server = setupGistServer();
    const a = testDevice('device-a');
    await notes(a).save(1, 'A note');

    const outcome = synced(await enableGistSync(a.deps));
    const state = await loadGistState(a.db);
    const [id = ''] = server.ids();

    expect(outcome.pushed).toBe(true);
    expect(server.ids()).toHaveLength(1);
    expect(state).toMatchObject({ enabled: true, phase: 'idle', gistId: id, lastError: null });
    expect(state.lastSyncedAt).not.toBeNull();
    expect(gistData(server, id).notes.map((n) => n.body)).toEqual(['A note']);
    expect(server.calls('POST /gists')).toBe(1);
  });

  it('finds the gist another device made and merges with it instead of making another', async () => {
    const { server, b } = await enabledPair();

    expect(server.ids()).toHaveLength(1);
    expect((await notes(b).get(1))?.body).toBe('From A');
    expect((await loadGistState(b.db)).gistId).toBe(server.ids()[0]);
  });

  it('refuses a public gist with the extension description', async () => {
    const server = setupGistServer();
    server.seed({ description: GIST_DESCRIPTION, files: { [META_FILE]: '{}' }, isPublic: true });
    const a = testDevice('device-a');

    const outcome = await enableGistSync(a.deps);

    expect(outcome.status === 'failed' && outcome.error.messageKey).toBe('errors.gist.public');
    expect((await loadGistState(a.db)).enabled).toBe(false);
  });
});

describe('runGistSync', () => {
  it('does nothing while sync is off', async () => {
    const server = setupGistServer();

    expect(await runGistSync(testDevice('device-a').deps)).toEqual({ status: 'off' });
    expect(server.calls('GET /gists')).toBe(0);
  });

  it('brings an edit of the other device and sends this one, so both converge', async () => {
    const { a, b } = await enabledPair();
    await notes(b).save(2, 'From B');
    synced(await runGistSync(b.deps));
    await createTagStore(a.db, { meta: a.deps.meta }).create('React');

    synced(await runGistSync(a.deps));
    synced(await runGistSync(b.deps));

    expect((await notes(a).get(2))?.body).toBe('From B');
    expect((await b.db.tags.toArray()).map((tag) => tag.name)).toEqual(['React']);
  });

  it('takes a backup of the user data before a merge that writes', async () => {
    const { a, b } = await enabledPair();
    await notes(b).save(1, 'Changed by B');
    synced(await runGistSync(b.deps));

    synced(await runGistSync(a.deps));
    const rolling = (await a.db.gistBackups.toArray()).filter((backup) => backup.pinned !== true);

    expect(rolling.at(-1)?.file.notes.map((n) => n.body)).toEqual(['From A']);
    expect((await notes(a).get(1))?.body).toBe('Changed by B');
  });

  it('merges again when another device wrote between the parts and the meta', async () => {
    const { server, a, id } = await enabledPair();
    await notes(a).save(3, 'A edits');
    const before = server.calls('GET /gists/:id');
    // A run reads the gist twice before its meta: the pull, then the check after the parts.
    server.onRequest('GET /gists/:id', (count) => {
      if (count === before + 2) {
        writeAsOtherDevice(server, id, addNote(4, 'C edits'));
      }
    });

    const outcome = synced(await runGistSync(a.deps));
    const bodies = gistData(server, id).notes.map((n) => n.body);

    expect(outcome.attempts).toBe(2);
    expect((await notes(a).get(4))?.body).toBe('C edits');
    expect(bodies).toContain('C edits');
    expect(bodies).toContain('A edits');
  });

  it('deletes parts no meta names only once their write is half an hour old', async () => {
    const { server, a, id } = await enabledPair();
    const now = a.clock.now();
    const old = `repo-organizer.notes.${(now - 60 * 60_000).toString(36)}.gone.1.json`;
    const fresh = `repo-organizer.notes.${(now - 60_000).toString(36)}.inflight.1.json`;
    server.write(id, { [old]: '{}', [fresh]: '{}' });
    await notes(a).save(3, 'A edits');

    synced(await runGistSync(a.deps));
    const names = [...(server.files(id)?.keys() ?? [])];

    expect(names).not.toContain(old);
    expect(names).toContain(fresh);
  });

  it('sees another write within the same second by its write id', async () => {
    const { server, a, id } = await enabledPair({ sameSecond: true });
    await notes(a).save(3, 'A edits');
    const before = server.calls('GET /gists/:id');
    server.onRequest('GET /gists/:id', (count) => {
      if (count === before + 2) {
        writeAsOtherDevice(server, id, addNote(4, 'C edits'));
      }
    });

    const outcome = synced(await runGistSync(a.deps));

    expect(outcome.attempts).toBe(2);
    expect(gistData(server, id).notes.map((n) => n.body)).toContain('C edits');
  });

  it('merges again when another device wrote just before the parts went in (T2)', async () => {
    const { server, a, id } = await enabledPair();
    await notes(a).save(3, 'A edits');
    const patches = server.calls('PATCH /gists/:id');
    server.onRequest('PATCH /gists/:id', (count) => {
      if (count === patches + 1) {
        writeAsOtherDevice(server, id, addNote(4, 'C edits'));
      }
    });

    const outcome = synced(await runGistSync(a.deps));
    const bodies = gistData(server, id).notes.map((n) => n.body);

    expect(outcome.attempts).toBe(2);
    expect(bodies).toEqual(expect.arrayContaining(['A edits', 'C edits', 'From A']));
  });

  it('merges again when another meta won between the meta write and the read-back (T2)', async () => {
    const { server, a, id } = await enabledPair();
    await notes(a).save(3, 'A edits');
    const before = server.calls('GET /gists/:id');
    // The pull, the check, then the read-back after the meta: the other device writes before it.
    server.onRequest('GET /gists/:id', (count) => {
      if (count === before + 3) {
        writeAsOtherDevice(server, id, addNote(4, 'C edits'));
      }
    });

    const outcome = synced(await runGistSync(a.deps));
    const bodies = gistData(server, id).notes.map((n) => n.body);

    expect(outcome.attempts).toBe(2);
    expect(bodies).toEqual(expect.arrayContaining(['A edits', 'C edits']));
    expect(allNamed(server.files(id) ?? new Map())).toBe(true);
  });

  it('gives up after three tries when the gist keeps changing, stays on, leaves no parts', async () => {
    const { server, a, id } = await enabledPair();
    await notes(a).save(3, 'A edits');
    const before = server.calls('GET /gists/:id');
    server.onRequest('GET /gists/:id', (count) => {
      if ((count - before) % 2 === 0) {
        writeAsOtherDevice(server, id, addNote(count, 'C edits'));
      }
    });

    const outcome = await runGistSync(a.deps);

    expect(outcome.status === 'failed' && outcome.error.messageKey).toBe('errors.gist.race');
    expect(outcome.status === 'failed' && outcome.disabled).toBe(false);
    expect((await loadGistState(a.db)).enabled).toBe(true);
    expect(allNamed(server.files(id) ?? new Map())).toBe(true);
  });

  it('recovers a gist whose meta names a missing part, from this device (code review H5)', async () => {
    const { server, a, id } = await enabledPair();
    const metaFile = readMeta(server.files(id) ?? new Map());
    const [notesPart = ''] = metaFile.success ? metaFile.data.files.notes : [];
    server.write(id, { [notesPart]: null });

    const outcome = synced(await runGistSync(a.deps));

    expect(outcome.attempts).toBe(3);
    expect((await notes(a).get(1))?.body).toBe('From A');
    expect(gistData(server, id).notes.map((n) => n.body)).toEqual(['From A']);
  });

  it('fails cleanly on a file GitHub cut, and never reads its raw URL', async () => {
    const server = setupGistServer({ truncateAt: 200 });
    const a = testDevice('device-a');
    await notes(a).save(1, 'Long '.repeat(100));

    const outcome = await enableGistSync(a.deps);

    expect(outcome.status === 'failed' && outcome.error.messageKey).toBe('errors.gist.fileCut');
    expect((await loadGistState(a.db)).enabled).toBe(false);
    expect(server.calls('GET raw')).toBe(0);
    expect((await notes(a).get(1))?.body).toBe('Long '.repeat(100));
    expect(gistText(server, server.ids()[0] ?? '')).toContain('Long');
  });
});
