// Re-review N2, N3, N7, N9 through whole syncs: the deletion guard names the plan it stopped, a
// confirmation lets only that plan through, a plan that grew stops again with the new numbers, a
// device joining with the sync off confirms through the enable, and a far-future mark of another
// device in the devices map is clamped, so it neither keeps tombstones nor pushes others out.
import { describe, expect, it } from 'vitest';
import { setupGistServer } from '../../../tests/support/gist-server';
import { gistData, writeAsOtherDevice } from '../../../tests/support/gist-payload-access';
import { testDevice, type TestDevice } from '../../../tests/support/gist-sync';
import { folder, note, meta } from '../../../tests/support/sync-data';
import { createNoteStore } from '@/features/notes/note-store';
import { enableGistSync } from './gist-enable';
import { loadGistState } from './gist-state-store';
import { allowMassDeletion, runGistSync, type GistSyncOutcome } from './gist-sync';

const notes = (device: TestDevice) => createNoteStore(device.db, { meta: device.deps.meta });

function synced(outcome: GistSyncOutcome) {
  if (outcome.status !== 'synced') {
    throw new Error(`Expected a sync, got ${JSON.stringify(outcome)}`);
  }
  return outcome;
}

const messageOf = (outcome: GistSyncOutcome) =>
  outcome.status === 'failed' ? outcome.error.messageKey : null;

async function withNotes(device: TestDevice, count: number): Promise<void> {
  for (let repoId = 1; repoId <= count; repoId += 1) {
    await notes(device).save(repoId, `Note ${String(repoId)}`);
  }
}

async function emptyNotes(device: TestDevice, from: number, to: number): Promise<void> {
  for (let repoId = from; repoId <= to; repoId += 1) {
    await notes(device).save(repoId, '');
  }
}

describe('a confirmation names one plan (re-review N3)', () => {
  it('stops again with new numbers when the plan grew after the confirmation', async () => {
    setupGistServer();
    const a = testDevice('device-a');
    const b = testDevice('device-b');
    await withNotes(a, 80);
    synced(await enableGistSync(a.deps));
    synced(await enableGistSync(b.deps));
    await emptyNotes(b, 1, 60);
    b.clock.advance(60_000);
    synced(await runGistSync(b.deps));
    a.clock.advance(60_000);
    expect(messageOf(await runGistSync(a.deps))).toBe('errors.gist.massDelete');
    const first = (await loadGistState(a.db)).massDelete;

    expect(first?.counts).toEqual({ notes: 60 });
    expect(await allowMassDeletion(a.db, first?.token ?? '')).toBe(true);
    await emptyNotes(b, 61, 70);
    b.clock.advance(60_000);
    synced(await runGistSync(b.deps));
    a.clock.advance(60_000);
    const again = await runGistSync(a.deps);
    const second = (await loadGistState(a.db)).massDelete;

    expect(messageOf(again)).toBe('errors.gist.confirmChanged');
    expect(second?.counts).toEqual({ notes: 70 });
    expect((await notes(a).listLive()).length).toBe(80);
    expect(await allowMassDeletion(a.db, first?.token ?? '')).toBe(false);
    expect(await allowMassDeletion(a.db, second?.token ?? '')).toBe(true);
    a.clock.advance(60_000);
    synced(await runGistSync(a.deps));
    expect((await notes(a).listLive()).length).toBe(10);
  });
});

describe('the first sync of an enable (re-review N9)', () => {
  it('stops with the sync off, and the enable can carry the confirmation', async () => {
    // Folders merge by last write wins: B's later deletions end A's older copies.
    setupGistServer();
    const ids = Array.from({ length: 60 }, (_, i) => `f-${String(i)}`);
    const b = testDevice('device-b');
    await b.db.folders.bulkPut(ids.map((id) => folder(id, id, null, meta(1, 'device-b'))));
    synced(await enableGistSync(b.deps));
    await b.db.folders.bulkPut(ids.map((id) => folder(id, id, null, meta(5, 'device-b', true))));
    b.clock.advance(60_000);
    synced(await runGistSync(b.deps));
    const a = testDevice('device-a');
    await a.db.folders.bulkPut(ids.map((id) => folder(id, id, null, meta(-60, 'device-a'))));

    expect(messageOf(await enableGistSync(a.deps))).toBe('errors.gist.massDelete');
    const stopped = await loadGistState(a.db);
    expect(stopped).toMatchObject({ enabled: false, massDelete: { counts: { folders: 60 } } });

    expect(await allowMassDeletion(a.db, stopped.massDelete?.token ?? '')).toBe(true);
    synced(await enableGistSync(a.deps));
    expect((await a.db.folders.toArray()).filter((f) => f.deletedAt === null)).toEqual([]);
  });
});

describe('device marks in the gist (re-review N7)', () => {
  it('clamps a far-future mark of another device, and keeps this device in the map', async () => {
    const server = setupGistServer();
    const a = testDevice('device-a');
    synced(await enableGistSync(a.deps));
    const id = server.ids()[0] ?? '';
    const ghosts = Object.fromEntries(
      Array.from({ length: 40 }, (_, i) => [
        `ghost-${String(i)}`,
        { lastSyncedAt: '2099-01-01T00:00:00.000Z' },
      ]),
    );
    writeAsOtherDevice(server, id, (data) => ({
      ...data,
      notes: [note(1, 'From the ghost', meta(1, 'ghost-0'))],
      devices: { ...data.devices, ...ghosts },
    }));

    a.clock.advance(60_000);
    await notes(a).save(2, 'A edit, so A pushes');
    synced(await runGistSync(a.deps));
    const devices = gistData(server, id).devices;
    const marks = Object.values(devices).map((seen) => Date.parse(seen.lastSyncedAt));

    expect(Object.keys(devices)).toContain('device-a');
    expect(Math.max(...marks)).toBeLessThanOrEqual(a.clock.now());
  });
});
