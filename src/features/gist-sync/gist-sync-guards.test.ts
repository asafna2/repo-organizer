// Fix round, through whole syncs: the guards against what a gist writer can do to this device. A
// pull that would end many local records stops until the user confirms once (decision 4,
// security review M5); a batch from the gist never gives this device star work or undo power
// (decision 2, security review H1); a far-future stamp cannot win for ever (security review M1);
// links to private repositories and private GitHub Lists never reach the gist (decision 3,
// security review M4); conflict copies are capped (L3); and the gist can be deleted (L5).
import { describe, expect, it } from 'vitest';
import { sampleRepo } from '../../../tests/fixtures/repos';
import { setupGistServer } from '../../../tests/support/gist-server';
import {
  gistData,
  gistText,
  gistVectors,
  writeAsOtherDevice,
} from '../../../tests/support/gist-payload-access';
import { testDevice, type TestDevice } from '../../../tests/support/gist-sync';
import { at, batch, meta, note } from '../../../tests/support/sync-data';
import { idSequence } from '../../../tests/support/user-data';
import { createFolderStore } from '@/features/folders/folder-store';
import { createLinkStore } from '@/features/links/link-store';
import { createNoteStore } from '@/features/notes/note-store';
import { createImportBatchStore } from '@/features/owners/import-batch-store';
import { GIST_DESCRIPTION } from '@/features/github-api/gist-api';
import { deleteSyncGist, enableGistSync } from './gist-enable';
import { isListMarker } from './gist-privacy';
import { loadGistState } from './gist-state-store';
import { allowMassDeletion, runGistSync, type GistSyncOutcome } from './gist-sync';
import { MAX_CONFLICTS_PER_REPO, recordLostNotes } from './note-conflicts-store';

function notes(device: TestDevice) {
  return createNoteStore(device.db, { meta: device.deps.meta });
}

function synced(outcome: GistSyncOutcome) {
  if (outcome.status !== 'synced') {
    throw new Error(`Expected a sync, got ${JSON.stringify(outcome)}`);
  }
  return outcome;
}

async function pair() {
  const server = setupGistServer();
  const a = testDevice('device-a');
  const b = testDevice('device-b');
  synced(await enableGistSync(a.deps));
  synced(await enableGistSync(b.deps));
  return { server, a, b, id: server.ids()[0] ?? '' };
}

async function sync(...devices: readonly TestDevice[]): Promise<void> {
  for (const device of devices) {
    device.clock.advance(60_000);
    synced(await runGistSync(device.deps));
  }
}

describe('the mass-deletion guard (decision 4)', () => {
  it('stops before writing, keeps sync on, and lets one confirmed run through', async () => {
    const { a, b } = await pair();
    for (let repoId = 1; repoId <= 60; repoId += 1) {
      await notes(a).save(repoId, `Note ${String(repoId)}`);
    }
    await sync(a, b);
    for (let repoId = 1; repoId <= 60; repoId += 1) {
      await notes(b).save(repoId, '');
    }
    await sync(b);

    const stopped = await runGistSync(a.deps);
    const state = await loadGistState(a.db);

    expect(stopped.status === 'failed' && stopped.error.messageKey).toBe('errors.gist.massDelete');
    expect(state).toMatchObject({ enabled: true, massDelete: { counts: { notes: 60 } } });
    expect((await notes(a).listLive()).length).toBe(60);

    expect(await allowMassDeletion(a.db, state.massDelete?.token ?? '')).toBe(true);
    synced(await runGistSync(a.deps));

    expect(await notes(a).listLive()).toEqual([]);
    expect((await loadGistState(a.db)).massDelete).toBeNull();
    expect((await loadGistState(a.db)).allowMassDeleteToken).toBeNull();
  });
});

describe('import batches from the gist (decision 2, security review H1)', () => {
  it('never store a batch that claims this device, nor give a batch of this device new work', async () => {
    const { server, a, id } = await pair();
    const own = batch('b-own', 'device-a', meta(5, 'device-a'), {
      ownerLogin: 'example-org',
      items: [{ repoId: 3001, action: 'star', folderId: null, status: 'done' }],
    });
    await a.db.importBatches.put(own);
    await sync(a);
    writeAsOtherDevice(server, id, (data) => ({
      ...data,
      importBatches: [
        batch('b-forged', 'device-a', meta(30, 'device-x')),
        {
          ...own,
          ...meta(30, 'device-x'),
          ownerLogin: 'attacker-org',
          createdFolderIds: ['f-x'],
          items: [
            { repoId: 3001, action: 'star', folderId: null, status: 'pending' },
            { repoId: 666, action: 'star', folderId: null, status: 'pending' },
          ],
        },
      ],
    }));

    await sync(a);
    const pending = await createImportBatchStore(a.db, { meta: a.deps.meta }).withPending();
    const stored = await a.db.importBatches.get('b-own');

    expect(pending).toEqual([]);
    expect(await a.db.importBatches.get('b-forged')).toBeUndefined();
    expect(stored?.ownerLogin).toBe('example-org');
    expect(stored?.createdFolderIds).toEqual([]);
    expect(stored?.items).toEqual(own.items);
  });
});

describe('far-future stamps (security review M1)', () => {
  it('cannot win for ever: a later edit wins on both devices', async () => {
    const { server, a, b, id } = await pair();
    await b.db.notes.put(
      note(7, 'From 2099', {
        updatedAt: '2099-01-01T00:00:00.000Z',
        deletedAt: null,
        deviceId: 'device-b',
      }),
    );
    await sync(b, a);

    // B clamps its own record before it merges, so the gist never carries 2099.
    expect(gistData(server, id).notes[0]?.updatedAt.startsWith('2099')).toBe(false);
    await notes(a).save(7, 'Edited later');
    await sync(a, b, a);

    expect((await notes(a).get(7))?.body).toBe('Edited later');
    expect((await notes(b).get(7))?.body).toBe('Edited later');
  });
});

describe('private names (decision 3, security review M4)', () => {
  it('keeps links to private repositories and private Lists out of the gist', async () => {
    const { server, a, b, id } = await pair();
    await a.db.repos.put(
      sampleRepo({ id: 5, fullName: 'example-user/secret-plans', isPrivate: true }),
    );
    const links = createLinkStore(a.db, { meta: a.deps.meta });
    await links.add({ repoId: 7 }, { url: 'https://github.com/example-user/secret-plans/pull/3' });
    await links.add({ repoId: 7 }, { url: 'https://example.com/open' });
    const created = await createFolderStore(a.db, { meta: a.deps.meta }).create({ name: 'Mapped' });
    const folderId = created.success ? created.data.id : '';
    const stored = await a.db.folders.get(folderId);
    const list = { listId: 'UL_secret', name: 'Hidden list', isPrivate: true, lastPushedAt: null };
    await a.db.folders.put({ ...stored, ...meta(20, 'device-a'), githubList: list } as never);
    await sync(a, b);
    await createFolderStore(b.db, { meta: b.deps.meta }).rename(folderId, 'Renamed');
    await sync(b, a);

    expect(gistText(server, id)).not.toContain('secret-plans');
    expect(gistText(server, id)).not.toContain('Hidden list');
    expect(gistText(server, id)).toContain('example.com/open');
    expect(await a.db.folders.get(folderId)).toMatchObject({ name: 'Renamed', githubList: list });
    expect(isListMarker(gistData(server, id).folders[0]?.githubList ?? null)).toBe(true);
  });
});

describe('conflict copies (security review L3, re-review N11)', () => {
  it('never drop a copy to make room: a run that needs one more stops and keeps the text', async () => {
    const { server, a, b, id } = await pair();
    const newId = idSequence('copy');
    for (let i = 0; i < MAX_CONFLICTS_PER_REPO; i += 1) {
      const stamp = { updatedAt: at(i), deviceId: 'device-b' };
      await recordLostNotes(
        a.db,
        [{ repoId: 1, body: `Copy ${String(i)}`, lost: stamp, won: stamp }],
        at(10 + i),
        newId,
      );
    }
    const before = gistData(server, id);
    const beforeVv = gistVectors(server, id).get(1) ?? {};
    await notes(a).save(1, 'A edit');
    await sync(a, a);
    b.clock.advance(5 * 60_000);
    await notes(b).save(1, 'B edit, newer');
    const bNote = await b.db.notes.get(1);
    writeAsOtherDevice(
      server,
      id,
      () => ({ ...before, notes: bNote === undefined ? [] : [bNote] }),
      {},
      new Map([[1, { ...beforeVv, 'device-b': 1 }]]),
    );

    a.clock.advance(60_000);
    const stopped = await runGistSync(a.deps);
    const kept = (await a.db.noteConflicts.toArray()).map((copy) => copy.body);

    expect(stopped.status === 'failed' && stopped.error.messageKey).toBe(
      'errors.gist.conflictsFull',
    );
    expect((await loadGistState(a.db)).enabled).toBe(true);
    expect((await notes(a).get(1))?.body).toBe('A edit');
    expect(kept).toHaveLength(MAX_CONFLICTS_PER_REPO);
    expect(kept).toContain('Copy 0');
  });
});

describe('deleting the gist (security review L5)', () => {
  it('deletes it on GitHub and turns the sync off, keeping local data', async () => {
    const { server, a } = await pair();
    await notes(a).save(1, 'Stays here');

    const deleted = await deleteSyncGist(a.deps);

    expect(deleted.success).toBe(true);
    expect(server.ids()).toEqual([]);
    expect((await loadGistState(a.db)).enabled).toBe(false);
    expect((await notes(a).get(1))?.body).toBe('Stays here');
  });

  it('deletes every sync gist, and counts one already gone as deleted (re-review N12)', async () => {
    const { server, a, id } = await pair();
    const files = Object.fromEntries(server.files(id) ?? new Map<string, string>());
    const other = server.seed({ description: GIST_DESCRIPTION, files });
    const unrelated = server.seed({ description: 'Mine', files: { 'a.txt': 'x' } });
    server.remove(id);

    const deleted = await deleteSyncGist(a.deps);
    const again = await deleteSyncGist(a.deps);

    expect(deleted.success).toBe(true);
    expect(server.ids()).toEqual([unrelated]);
    expect(server.ids()).not.toContain(other);
    expect((await loadGistState(a.db)).enabled).toBe(false);
    expect(again.success ? null : again.error.messageKey).toBe('errors.gist.noGist');
  });
});
