// Third fix round (re-review 2: H-1, H-2, N4, N10, L-3; R3-1 to R3-7): note conflicts through
// whole syncs, decided by per-note version vectors. Sequential edits never make a copy, on two or
// three devices. A text is never lost without a copy: not to a stale writer whose PATCH overwrote
// the gist, not to an edit made while a sync runs (also several autosaves while typing), not to a
// deletion on another device (the edit wins), not to clock skew between devices. Turning the sync
// off and on again against the same gist keeps what both sides know (R3-6).
import { describe, expect, it } from 'vitest';
import { setupGistServer, type GistServer } from '../../../tests/support/gist-server';
import { testDevice, type TestDevice } from '../../../tests/support/gist-sync';
import { createNoteStore } from '@/features/notes/note-store';
import type { SyncMetaSource } from '@/shared/sync-meta/sync-meta';
import { enableGistSync } from './gist-enable';
import { disableGistSync, runGistSync, type GistSyncOutcome } from './gist-sync';

const DAY = 24 * 60 * 60_000;

const notes = (device: TestDevice) => createNoteStore(device.db, { meta: device.deps.meta });

function synced(outcome: GistSyncOutcome) {
  if (outcome.status !== 'synced') {
    throw new Error(`Expected a sync, got ${JSON.stringify(outcome)}`);
  }
  return outcome;
}

async function sync(...devices: readonly TestDevice[]): Promise<void> {
  for (const device of devices) {
    device.clock.advance(60_000);
    synced(await runGistSync(device.deps));
  }
}

async function bodyOf(device: TestDevice, repoId: number): Promise<string | null> {
  const note = await device.db.notes.get(repoId);
  return note === undefined || note.deletedAt !== null ? null : note.body;
}

async function copiesOf(...devices: readonly TestDevice[]): Promise<readonly string[]> {
  const all = await Promise.all(devices.map((d) => d.db.noteConflicts.toArray()));
  return all.flat().map((copy) => copy.body);
}

/** Every text a device still holds for the note: the note itself and its copies. */
async function textsOf(repoId: number, ...devices: readonly TestDevice[]) {
  const bodies = await Promise.all(devices.map((d) => bodyOf(d, repoId)));
  const copies = await Promise.all(
    devices.map((d) => d.db.noteConflicts.where('repoId').equals(repoId).toArray()),
  );
  return new Set([...bodies, ...copies.flat().map((copy) => copy.body)]);
}

async function pair(): Promise<{ server: GistServer; a: TestDevice; b: TestDevice }> {
  const server = setupGistServer();
  const a = testDevice('device-a');
  const b = testDevice('device-b');
  await notes(a).save(1, 'A0');
  synced(await enableGistSync(a.deps));
  synced(await enableGistSync(b.deps));
  return { server, a, b };
}

/**
 * The device with a meta source that runs `edit` once, inside the next write transaction of the
 * sync, before it reads the user data again: an edit made between the merge's read and its write.
 */
function withEditInWrite(device: TestDevice) {
  let pending: (() => Promise<void>) | null = null;
  const base = device.deps.meta;
  const meta: SyncMetaSource = {
    forWrite: async () => {
      const run = pending;
      pending = null;
      if (run !== null) {
        await run();
      }
      return base.forWrite();
    },
    remember: () => base.remember(),
  };
  const arm = (edit: () => Promise<void>) => {
    pending = edit;
  };
  return { deps: { ...device.deps, meta }, arm };
}

/** A save as the editor makes it, without the sync's stamper: the text as typed, stamped now. */
async function typed(device: TestDevice, repoId: number, body: string): Promise<void> {
  device.clock.advance(1_000);
  await device.db.notes.put({
    repoId,
    body,
    updatedAt: new Date(device.clock.now()).toISOString(),
    deletedAt: null,
    deviceId: device.id,
  });
}

describe('sequential edits (re-review 2, H-1)', () => {
  it('make no conflict copy over six rounds of edits on alternate devices', async () => {
    const { a, b } = await pair();
    for (let round = 1; round <= 6; round += 1) {
      const [editor, other] = round % 2 === 1 ? [a, b] : [b, a];
      await notes(editor).save(1, `Round ${String(round)} on ${editor.id}`);
      await sync(editor, other);
    }

    expect(await bodyOf(a, 1)).toBe('Round 6 on device-b');
    expect(await bodyOf(b, 1)).toBe('Round 6 on device-b');
    expect(await copiesOf(a, b)).toEqual([]);
  });

  it('make no conflict copy on three devices taking turns', async () => {
    const { a, b } = await pair();
    const c = testDevice('device-c');
    synced(await enableGistSync(c.deps));
    const devices = [a, b, c];
    for (let round = 0; round < 6; round += 1) {
      const editor = devices[round % 3] ?? a;
      await notes(editor).save(1, `Round ${String(round)} on ${editor.id}`);
      await sync(editor, ...devices.filter((d) => d !== editor));
    }

    for (const device of devices) {
      expect(await bodyOf(device, 1)).toBe('Round 5 on device-c');
    }
    expect(await copiesOf(a, b, c)).toEqual([]);
  });
});

describe('a stale writer (re-review N4, L-3)', () => {
  it('overwrites the gist with an older merge, and no text is lost', async () => {
    const { server, a, b } = await pair();
    await sync(a, b);
    await notes(a).save(1, 'A edit');
    await notes(b).save(1, 'B edit');
    await notes(b).save(2, 'Something else of B');
    const patches = server.calls('PATCH /gists/:id');
    // A's whole run lands between B's check and B's PATCH: B's PATCH then replaces it.
    server.onRequest('PATCH /gists/:id', async (count) => {
      if (count === patches + 1) {
        a.clock.advance(30_000);
        synced(await runGistSync(a.deps));
      }
    });
    b.clock.advance(60_000);
    synced(await runGistSync(b.deps));
    server.onRequest('PATCH /gists/:id', null);
    await sync(a, b, a, b);

    expect(await bodyOf(a, 1)).toBe(await bodyOf(b, 1));
    expect(await textsOf(1, a, b)).toEqual(new Set(['A edit', 'B edit']));
    expect(await bodyOf(a, 2)).toBe('Something else of B');
  });

  it('keeps a text a third device took before the overwrite', async () => {
    const { server, a, b } = await pair();
    const c = testDevice('device-c');
    synced(await enableGistSync(c.deps));
    await sync(a, b);
    await notes(a).save(1, 'A edit');
    await notes(b).save(2, 'B has something to push');
    const patches = server.calls('PATCH /gists/:id');
    server.onRequest('PATCH /gists/:id', async (count) => {
      if (count === patches + 1) {
        await sync(a, c);
      }
    });
    await sync(b);
    server.onRequest('PATCH /gists/:id', null);
    await sync(c, a, b, c);

    for (const device of [a, b, c]) {
      expect(await bodyOf(device, 1)).toBe('A edit');
    }
    expect(await copiesOf(a, b, c)).toEqual([]);
  });
});

describe('a device that joins with an old note (round 3 review, LOW b)', () => {
  it('respects a later deletion elsewhere, and keeps its own text as a copy', async () => {
    setupGistServer();
    const b = testDevice('device-b', 5);
    await notes(b).save(5, 'Old text on B, never synced');
    const a = testDevice('device-a');
    await notes(a).save(5, 'On A');
    synced(await enableGistSync(a.deps));
    await notes(a).save(5, '');
    await sync(a);

    synced(await enableGistSync(b.deps));
    await sync(a);

    expect(await bodyOf(a, 5)).toBeNull();
    expect(await bodyOf(b, 5)).toBeNull();
    expect(await copiesOf(b)).toEqual(['Old text on B, never synced']);
  });

  it('keeps its text when it was written after the deletion elsewhere', async () => {
    setupGistServer();
    const a = testDevice('device-a');
    await notes(a).save(5, 'On A');
    synced(await enableGistSync(a.deps));
    await notes(a).save(5, '');
    await sync(a);
    const b = testDevice('device-b', 60);
    await notes(b).save(5, 'Written on B after the deletion');

    synced(await enableGistSync(b.deps));
    await sync(a);

    expect(await bodyOf(a, 5)).toBe('Written on B after the deletion');
    expect(await copiesOf(a, b)).toEqual([]);
  });
});

describe('a deletion against an edit (R3 note 1)', () => {
  it('keeps the edit on every device, and leaves no copy', async () => {
    const { a, b } = await pair();
    await sync(a, b);
    await notes(a).save(1, '');
    await notes(b).save(1, 'B keeps writing');
    await sync(a, b, a, b);

    expect(await bodyOf(a, 1)).toBe('B keeps writing');
    expect(await bodyOf(b, 1)).toBe('B keeps writing');
    expect(await copiesOf(a, b)).toEqual([]);
  });

  it('deletes everywhere when the deletion came after the edit', async () => {
    const { a, b } = await pair();
    await notes(b).save(1, 'B edit');
    await sync(b, a);
    await notes(a).save(1, '');
    await sync(a, b);

    expect(await bodyOf(a, 1)).toBeNull();
    expect(await bodyOf(b, 1)).toBeNull();
    expect(await copiesOf(a, b)).toEqual([]);
  });
});

describe('clock skew between devices (R3-3, R3-4)', () => {
  it('takes an edit made after a sync even when its stamp is older', async () => {
    const server = setupGistServer();
    const a = testDevice('device-a');
    // B's clock is two days behind: its stamps are older than A's for later edits.
    const b = testDevice('device-b', 10 - (2 * DAY) / 60_000);
    await notes(a).save(1, 'A0');
    synced(await enableGistSync(a.deps));
    synced(await enableGistSync(b.deps));
    await notes(a).save(1, 'A edit');
    await sync(a, b);
    await notes(b).save(1, 'B edit, later but stamped earlier');
    await sync(b, a, b);

    expect(server.ids()).toHaveLength(1);
    expect(await bodyOf(a, 1)).toBe('B edit, later but stamped earlier');
    expect(await bodyOf(b, 1)).toBe('B edit, later but stamped earlier');
    expect(await copiesOf(a, b)).toEqual([]);
  });

  it('converges on one text for parallel edits, whichever device resolves them', async () => {
    setupGistServer();
    const a = testDevice('device-a');
    const b = testDevice('device-b', 10 - (2 * DAY) / 60_000);
    await notes(a).save(1, 'A0');
    synced(await enableGistSync(a.deps));
    synced(await enableGistSync(b.deps));
    await notes(a).save(1, 'A side');
    await notes(b).save(1, 'B side');
    await sync(a, b, a, b);

    expect(await bodyOf(a, 1)).toBe(await bodyOf(b, 1));
    expect(await textsOf(1, a, b)).toEqual(new Set(['A side', 'B side']));
  });
});

describe('an edit made while a sync runs (re-review 2, H-2, N10, R3-2)', () => {
  it('keeps every text when the edit lands between the merge read and the write', async () => {
    const { server, a, b } = await pair();
    await sync(a, b);
    await notes(a).save(1, 'L on A');
    await notes(a).save(2, 'A has another change to push');
    await notes(b).save(1, 'P on B');
    await sync(b);
    const edit = withEditInWrite(a);
    const gets = server.calls('GET /gists/:id');
    server.onRequest('GET /gists/:id', (count) => {
      if (count === gets + 1) {
        edit.arm(() => typed(a, 1, 'A2'));
      }
    });
    a.clock.advance(60_000);
    synced(await runGistSync(edit.deps));
    server.onRequest('GET /gists/:id', null);
    await sync(b, a, b, a);

    expect(await bodyOf(a, 1)).toBe('A2');
    expect(await bodyOf(b, 1)).toBe('A2');
    expect(await textsOf(1, a, b)).toEqual(new Set(['A2', 'L on A', 'P on B']));
  });

  it('keeps the last typed text of autosaves during the pull, the write and the push', async () => {
    const { server, a, b } = await pair();
    await sync(a, b);
    await notes(b).save(1, 'P on B');
    await sync(b);
    const edit = withEditInWrite(a);
    const gets = server.calls('GET /gists/:id');
    server.onRequest('GET /gists/:id', async (count) => {
      if (count === gets + 1) {
        await typed(a, 1, 'A');
        edit.arm(async () => {
          await typed(a, 1, 'A typ');
          await typed(a, 1, 'A typing');
        });
      }
    });
    const patches = server.calls('PATCH /gists/:id');
    server.onRequest('PATCH /gists/:id', async (count) => {
      if (count === patches + 1) {
        await typed(a, 1, 'A typing done');
      }
    });
    a.clock.advance(60_000);
    synced(await runGistSync(edit.deps));
    server.onRequest('GET /gists/:id', null);
    server.onRequest('PATCH /gists/:id', null);
    await sync(a, b, a, b);

    expect(await bodyOf(a, 1)).toBe('A typing done');
    expect(await bodyOf(b, 1)).toBe('A typing done');
    expect(await textsOf(1, a, b)).toContain('P on B');
  });

  it('sends a mid-run edit of a note nobody else changed, with no copy of its own text', async () => {
    const { server, a, b } = await pair();
    await sync(a, b);
    await notes(a).save(1, 'T1');
    const edit = withEditInWrite(a);
    const gets = server.calls('GET /gists/:id');
    server.onRequest('GET /gists/:id', (count) => {
      if (count === gets + 1) {
        edit.arm(() => typed(a, 1, 'T2'));
      }
    });
    a.clock.advance(60_000);
    synced(await runGistSync(edit.deps));
    server.onRequest('GET /gists/:id', null);
    await sync(a, b);
    await notes(b).save(1, 'B after T2');
    await sync(b, a);

    expect(await bodyOf(a, 1)).toBe('B after T2');
    expect(await copiesOf(a, b)).toEqual([]);
  });
});

describe('turning the sync off and on again (R3-6)', () => {
  it('takes what another device changed meanwhile without a copy, and keeps its own edit', async () => {
    const { a, b } = await pair();
    for (let repoId = 2; repoId <= 5; repoId += 1) {
      await notes(a).save(repoId, `Note ${String(repoId)}`);
    }
    await sync(a, b);
    await disableGistSync(a.db);
    for (let repoId = 2; repoId <= 4; repoId += 1) {
      await notes(b).save(repoId, `Edited on B ${String(repoId)}`);
    }
    await sync(b);
    await notes(a).save(5, 'Edited on A while off');
    a.clock.advance(60_000);
    synced(await enableGistSync(a.deps));
    await sync(b);

    expect(await bodyOf(a, 2)).toBe('Edited on B 2');
    expect(await bodyOf(b, 5)).toBe('Edited on A while off');
    expect(await copiesOf(a, b)).toEqual([]);
  });
});
