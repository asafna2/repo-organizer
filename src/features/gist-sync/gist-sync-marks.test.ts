// Re-review N16: tests for fixes that had none. A device's mark in the devices map is the time
// of its pull, not of its push (code review L1: what it saw is what it pulled); turning the sync
// on forgets the note bases of any earlier gist (L6); and an unexpected error inside the enable
// leaves the sync off with the reason kept (M5).
import { describe, expect, it, vi } from 'vitest';
import { setupGistServer } from '../../../tests/support/gist-server';
import { gistText } from '../../../tests/support/gist-payload-access';
import { testDevice } from '../../../tests/support/gist-sync';
import { createNoteStore } from '@/features/notes/note-store';
import { enableGistSync } from './gist-enable';
import { META_FILE } from './gist-payload';
import { loadGistState } from './gist-state-store';
import { disableGistSync, runGistSync } from './gist-sync';

describe('the device mark (code review L1)', () => {
  it('is the time of the pull, even when the push comes later', async () => {
    const server = setupGistServer();
    const a = testDevice('device-a');
    await enableGistSync(a.deps);
    const id = server.ids()[0] ?? '';
    await createNoteStore(a.db, { meta: a.deps.meta }).save(1, 'To push');
    a.clock.advance(60_000);
    const pulledAt = new Date(a.clock.now()).toISOString();
    const pulls = server.calls('GET /gists/:id');
    server.onRequest('GET /gists/:id', (count) => {
      if (count === pulls + 1) {
        a.clock.advance(10 * 60_000);
      }
    });

    await runGistSync(a.deps);
    const metaFile = JSON.parse(server.files(id)?.get(META_FILE) ?? '{}') as {
      writtenAt: string;
      devices: Record<string, { lastSyncedAt: string }>;
    };

    expect(gistText(server, id)).toContain('To push');
    expect(metaFile.devices['device-a']?.lastSyncedAt).toBe(pulledAt);
    expect(Date.parse(metaFile.writtenAt)).toBeGreaterThan(Date.parse(pulledAt));
  });
});

describe('turning the sync on (code review L6, M5)', () => {
  it('keeps the note rows of the same gist, and forgets those of another (R3-6)', async () => {
    const server = setupGistServer();
    const a = testDevice('device-a');
    await enableGistSync(a.deps);
    await disableGistSync(a.db);
    const row = { repoId: 999, vv: { 'device-b': 1 }, textHash: 'x' };
    await a.db.gistNoteBases.put(row);

    await enableGistSync(a.deps);
    const kept = await a.db.gistNoteBases.get(999);
    await disableGistSync(a.db);
    server.remove(server.ids()[0] ?? '');
    await enableGistSync(a.deps);

    expect(kept).toEqual(row);
    expect(await a.db.gistNoteBases.get(999)).toBeUndefined();
  });

  it('leaves the sync off with the reason kept after an unexpected error', async () => {
    setupGistServer();
    const a = testDevice('device-a');
    // D62: only a device with user data takes the pinned backup, whose write fails here.
    await createNoteStore(a.db, { meta: a.deps.meta }).save(1, 'Kept');
    vi.spyOn(a.db.gistBackups, 'put').mockRejectedValue(new Error('disk full'));

    const outcome = await enableGistSync(a.deps);
    const state = await loadGistState(a.db);

    expect(outcome.status === 'failed' ? outcome.error.messageKey : null).toBe(
      'errors.gist.unexpected',
    );
    expect(state).toMatchObject({ enabled: false, gistId: null });
    expect(state.phase).not.toBe('running');
  });
});
