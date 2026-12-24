// T8.06 (PRD 3.7, decision of 2026-11-19): a failed sync never harms the local database. A gist
// deleted on GitHub, or a token without the Gists permission (403, 404), turns the sync off with a
// clear message; a token GitHub refuses (401, D62), a network failure or a server error leaves it
// on for the next try; a gist written by a newer version is never written over. Both sides editing
// one note keep the losing text as a conflict copy, and a tree repair is kept for a one-time notice.
import { describe, expect, it, vi } from 'vitest';
import { setupGistServer } from '../../../tests/support/gist-server';
import { testDevice, type TestDevice } from '../../../tests/support/gist-sync';
import { createFolderStore } from '@/features/folders/folder-store';
import { createNoteStore } from '@/features/notes/note-store';
import { GIST_SCHEMA_VERSION, META_FILE } from './gist-payload';
import { loadGistState } from './gist-state-store';
import { enableGistSync } from './gist-enable';
import { runGistSync, type GistSyncOutcome } from './gist-sync';

function notes(device: TestDevice) {
  return createNoteStore(device.db, { meta: device.deps.meta });
}

function failure(outcome: GistSyncOutcome) {
  if (outcome.status !== 'failed') {
    throw new Error(`Expected a failure, got ${outcome.status}`);
  }
  return outcome;
}

async function enabledDevice() {
  const server = setupGistServer();
  const a = testDevice('device-a');
  await notes(a).save(1, 'Keep me');
  await enableGistSync(a.deps);
  const [id = ''] = server.ids();
  return { server, a, id };
}

describe('a sync that cannot go on', () => {
  it('turns off in order when the gist was deleted, and leaves local data alone', async () => {
    const { server, a, id } = await enabledDevice();
    server.remove(id);

    const outcome = failure(await runGistSync(a.deps));
    const state = await loadGistState(a.db);

    expect(outcome.error.messageKey).toBe('errors.gist.deleted');
    expect(outcome.disabled).toBe(true);
    expect(state).toMatchObject({ enabled: false, phase: 'off' });
    expect(state.lastError?.messageKey).toBe('errors.gist.deleted');
    expect((await notes(a).get(1))?.body).toBe('Keep me');
  });

  it('turns off and asks for the Gists permission on 403', async () => {
    const { server, a } = await enabledDevice();
    server.failWith(403);

    const outcome = failure(await runGistSync(a.deps));

    expect(outcome.error.messageKey).toBe('errors.gist.permission');
    expect((await loadGistState(a.db)).enabled).toBe(false);
  });

  it('stays on when GitHub refuses the token (401), so a renewed token resumes it (D62)', async () => {
    const { server, a } = await enabledDevice();
    server.failWith(401);

    const outcome = failure(await runGistSync(a.deps));
    const state = await loadGistState(a.db);

    expect(outcome.error).toMatchObject({ code: 'token', messageKey: 'errors.gist.tokenRefused' });
    expect(outcome.disabled).toBe(false);
    expect(state).toMatchObject({ enabled: true, phase: 'error' });
    expect(state.lastError?.code).toBe('token');
    expect(state.gistId).not.toBeNull();

    server.failWith(null);
    expect((await runGistSync(a.deps)).status).toBe('synced');
  });

  // Review round 2 L4: a refusal is of the token the run loaded, so it dates from that load; a
  // token saved while the run was under way is newer than the refusal.
  it('dates a refusal of the token from when the run loaded it', async () => {
    const { server, a } = await enabledDevice();
    const loadedAt = a.clock.now() - 90_000;
    server.failWith(401);

    const refused = failure(await runGistSync({ ...a.deps, tokenLoadedAt: loadedAt }));
    server.failWith(500);
    const broken = failure(await runGistSync({ ...a.deps, tokenLoadedAt: loadedAt }));

    expect(refused.error.at).toBe(new Date(loadedAt).toISOString());
    expect(broken.error.at).toBe(new Date(a.clock.now()).toISOString());
  });

  it('never turns on, and makes no gist, when GitHub refuses the token', async () => {
    const server = setupGistServer();
    const a = testDevice('device-a');
    server.failWith(401);

    const outcome = failure(await enableGistSync(a.deps));

    expect(outcome.error.messageKey).toBe('errors.gist.tokenRefused');
    expect(server.calls('POST /gists')).toBe(0);
    expect((await loadGistState(a.db)).enabled).toBe(false);
  });

  it('asks for the Gists permission when even the gist list answers 404', async () => {
    const { server, a } = await enabledDevice();
    server.failWith(404);

    expect(failure(await runGistSync(a.deps)).error.messageKey).toBe('errors.gist.permission');
  });

  it('never turns on, and makes no gist, when the token lacks the permission', async () => {
    const server = setupGistServer();
    const a = testDevice('device-a');
    server.failWith(403);

    const outcome = failure(await enableGistSync(a.deps));

    expect(outcome.error.messageKey).toBe('errors.gist.permission');
    expect(server.calls('POST /gists')).toBe(0);
    expect((await loadGistState(a.db)).enabled).toBe(false);
  });

  it('stays on after a server error, for the next try', async () => {
    const { server, a } = await enabledDevice();
    server.failWith(502);

    const outcome = failure(await runGistSync(a.deps));

    expect(outcome.disabled).toBe(false);
    expect(outcome.error.messageKey).toBe('errors.github.http');
    expect(await loadGistState(a.db)).toMatchObject({ enabled: true, phase: 'error' });
  });

  it('never writes over a gist of a newer version', async () => {
    const { server, a, id } = await enabledDevice();
    const metaFile = JSON.parse(server.files(id)?.get(META_FILE) ?? '{}') as object;
    const newer = GIST_SCHEMA_VERSION + 1;
    server.write(id, { [META_FILE]: JSON.stringify({ ...metaFile, schemaVersion: newer }) });
    const patches = server.calls('PATCH /gists/:id');
    await notes(a).save(2, 'Not sent');

    const outcome = failure(await runGistSync(a.deps));

    expect(outcome.error.messageKey).toBe('errors.gist.futureVersion');
    expect(server.calls('PATCH /gists/:id')).toBe(patches);
    expect((await notes(a).get(2))?.body).toBe('Not sent');
  });
});

describe('a write that fails', () => {
  it('leaves the sync off when the gist cannot be created', async () => {
    const server = setupGistServer();
    server.onRequest('POST /gists', () => {
      server.failWith(500);
    });
    const a = testDevice('device-a');

    const outcome = failure(await enableGistSync(a.deps));

    expect(outcome.error.messageKey).toBe('errors.github.http');
    expect((await loadGistState(a.db)).enabled).toBe(false);
  });

  it('rolls the local write back, backup included, and keeps the sync on', async () => {
    const { a } = await enabledDevice();
    const b = testDevice('device-b');
    await enableGistSync(b.deps);
    await notes(b).save(1, 'Changed by B');
    await runGistSync(b.deps);
    const backups = await a.db.gistBackups.count();
    const stamp = await a.db.meta.get('lastStamp');
    // T1: the step after the backup and the record writes fails, so a rollback must undo them.
    vi.spyOn(a.db.noteConflicts, 'bulkPut').mockRejectedValue(new Error('Disk full'));

    const outcome = failure(await runGistSync(a.deps));

    expect(outcome.error.messageKey).toBe('errors.gist.storage');
    expect(outcome.disabled).toBe(false);
    expect((await notes(a).get(1))?.body).toBe('Keep me');
    expect(await a.db.gistBackups.count()).toBe(backups);
    expect(await a.db.meta.get('lastStamp')).toEqual(stamp);
  });
});

describe('what a merge keeps for the user', () => {
  it('keeps the losing text of a note both devices edited as a conflict copy', async () => {
    const { a } = await enabledDevice();
    const b = testDevice('device-b');
    await enableGistSync(b.deps);
    await notes(a).save(1, 'Edited on A');
    b.clock.advance(60_000);
    await notes(b).save(1, 'Edited on B');
    await runGistSync(a.deps);

    await runGistSync(b.deps);
    await runGistSync(a.deps);
    const copies = [
      ...(await a.db.noteConflicts.toArray()),
      ...(await b.db.noteConflicts.toArray()),
    ];

    expect((await notes(a).get(1))?.body).toBe('Edited on B');
    expect((await notes(b).get(1))?.body).toBe('Edited on B');
    // Each device that saw the loser keeps it; never the winner, never a lost text.
    expect(copies.length).toBeGreaterThan(0);
    expect(copies.every((copy) => copy.body === 'Edited on A')).toBe(true);
  });

  it('keeps a notice of the folders a merge repaired', async () => {
    const { a } = await enabledDevice();
    const b = testDevice('device-b');
    const foldersA = createFolderStore(a.db, { meta: a.deps.meta });
    const parent = await foldersA.create({ name: 'Parent', parentId: null });
    const parentId = parent.success ? parent.data.id : '';
    await runGistSync(a.deps);
    await enableGistSync(b.deps);
    const foldersB = createFolderStore(b.db, { meta: b.deps.meta });
    await foldersB.create({ name: 'Child', parentId });
    await foldersA.remove(parentId);
    await runGistSync(a.deps);

    await runGistSync(b.deps);
    const state = await loadGistState(b.db);

    expect(state.repairNotice?.count).toBeGreaterThanOrEqual(1);
    expect((await b.db.folders.toArray()).find((f) => f.name === 'Child')?.parentId).toBeNull();
  });
});
