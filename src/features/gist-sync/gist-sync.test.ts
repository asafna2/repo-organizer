// T8.06 (PRD 3.7, R7, R12): the sync run against a mock Gist server. Enabling is the live check of
// the user's button: it finds the extension's gist or creates a secret one, writes, reads back and
// verifies. A run pulls, merges (a backup of the user data first, when the merge writes), pushes
// and reads back; when another device wrote in between, it merges again, at most three times. A
// file GitHub cut is read through its raw URL.
import { describe, expect, it } from 'vitest';
import {
  setupGistServer,
  type GistServer,
  type GistServerOptions,
} from '../../../tests/support/gist-server';
import { testDevice, type TestDevice } from '../../../tests/support/gist-sync';
import { meta, note } from '../../../tests/support/sync-data';
import type { Note } from '@/shared/db/types';
import { createNoteStore } from '@/features/notes/note-store';
import { createTagStore } from '@/features/tags/tag-store';
import { GIST_DESCRIPTION } from '@/features/github-api/gist-api';
import { META_FILE } from './gist-payload';
import { loadGistState } from './gist-state-store';
import { enableGistSync } from './gist-enable';
import { runGistSync, type GistSyncOutcome } from './gist-sync';

function notes(device: TestDevice) {
  return createNoteStore(device.db, { meta: device.deps.meta });
}

/** Adds a note to the gist as a third device would, with a write id of its own. */
function writeAsOtherDevice(server: GistServer, id: string, added: Note): void {
  const files = server.files(id) ?? new Map<string, string>();
  const notesFile = JSON.parse(files.get('repo-organizer.notes.json') ?? '{}') as {
    readonly records: readonly unknown[];
  };
  const metaFile = JSON.parse(files.get(META_FILE) ?? '{}') as object;
  server.write(id, {
    'repo-organizer.notes.json': JSON.stringify({
      ...notesFile,
      records: [...notesFile.records.filter((r) => (r as Note).repoId !== added.repoId), added],
    }),
    [META_FILE]: JSON.stringify({ ...metaFile, writeId: `other-${String(added.repoId)}` }),
  });
}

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
  return { server, a, b };
}

describe('enableGistSync', () => {
  it('creates a secret gist with the local data, reads it back and turns sync on', async () => {
    const server = setupGistServer();
    const a = testDevice('device-a');
    await notes(a).save(1, 'A note');

    const outcome = synced(await enableGistSync(a.deps));
    const state = await loadGistState(a.db);
    const [id] = server.ids();

    expect(outcome.pushed).toBe(true);
    expect(server.ids()).toHaveLength(1);
    expect(state).toMatchObject({ enabled: true, phase: 'idle', gistId: id, lastError: null });
    expect(state.lastSyncedAt).not.toBeNull();
    expect(server.files(id ?? '')?.get('repo-organizer.notes.json')).toContain('A note');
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
    const backups = await a.db.gistBackups.toArray();

    expect(backups.at(-1)?.file.notes.map((n) => n.body)).toEqual(['From A']);
    expect((await notes(a).get(1))?.body).toBe('Changed by B');
  });

  it('merges again when another device wrote between the pull and the push', async () => {
    const { server, a } = await enabledPair();
    const [id = ''] = server.ids();
    await notes(a).save(3, 'A edits');
    const before = server.calls('GET /gists/:id');
    // A run reads the gist twice before it writes: the pull, then the check right before the push.
    server.onRequest('GET /gists/:id', (count) => {
      if (count === before + 2) {
        writeAsOtherDevice(server, id, note(4, 'C edits', meta(11, 'device-c')));
      }
    });

    const outcome = synced(await runGistSync(a.deps));
    const stored = server.files(id)?.get('repo-organizer.notes.json') ?? '';

    expect(outcome.attempts).toBe(2);
    expect((await notes(a).get(4))?.body).toBe('C edits');
    expect(stored).toContain('C edits');
    expect(stored).toContain('A edits');
  });

  it('sees another write within the same second by its write id', async () => {
    const { server, a } = await enabledPair({ sameSecond: true });
    const [id = ''] = server.ids();
    await notes(a).save(3, 'A edits');
    const before = server.calls('GET /gists/:id');
    server.onRequest('GET /gists/:id', (count) => {
      if (count === before + 2) {
        writeAsOtherDevice(server, id, note(4, 'C edits', meta(11, 'device-c')));
      }
    });

    const outcome = synced(await runGistSync(a.deps));

    expect(outcome.attempts).toBe(2);
    expect(server.files(id)?.get('repo-organizer.notes.json')).toContain('C edits');
  });

  it('gives up after three tries when the gist keeps changing, and stays on', async () => {
    const { server, a } = await enabledPair();
    const [id = ''] = server.ids();
    await notes(a).save(3, 'A edits');
    const before = server.calls('GET /gists/:id');
    const patches = server.calls('PATCH /gists/:id');
    server.onRequest('GET /gists/:id', (count) => {
      if ((count - before) % 2 === 0) {
        writeAsOtherDevice(server, id, note(count, 'C edits', meta(11, 'device-c')));
      }
    });

    const outcome = await runGistSync(a.deps);

    expect(outcome.status === 'failed' && outcome.error.messageKey).toBe('errors.gist.race');
    expect(outcome.status === 'failed' && outcome.disabled).toBe(false);
    expect((await loadGistState(a.db)).enabled).toBe(true);
    expect(server.calls('PATCH /gists/:id')).toBe(patches);
  });

  it('reads a file GitHub cut through its raw URL', async () => {
    const server = setupGistServer({ truncateAt: 200 });
    const a = testDevice('device-a');
    const b = testDevice('device-b');
    await notes(a).save(1, 'Long '.repeat(100));
    synced(await enableGistSync(a.deps));

    synced(await enableGistSync(b.deps));

    expect((await notes(b).get(1))?.body).toBe('Long '.repeat(100));
    expect(server.calls('GET raw')).toBeGreaterThan(0);
  });
});
