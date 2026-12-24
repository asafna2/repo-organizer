// Phase 8 (PRD 3.2, 3.7): the Gist sync messages of the background, for extension pages only.
// Enabling needs the acknowledgement of the "a secret gist is not private" warning; every answer
// carries the state the screen shows (with i18n keys only), and the conflict copies come with the
// current note and the repository's name, and end through the conflict store.
import { describe, expect, it, vi } from 'vitest';
import { sampleRepo } from '../../../tests/fixtures/repos';
import { setupTestDb } from '../../../tests/support/corpus-sync';
import { DASHBOARD_SENDER, appRouter, ask, githubSender } from '../../../tests/support/inject';
import { at, meta, note } from '../../../tests/support/sync-data';
import { idSequence, testStoreDeps } from '../../../tests/support/user-data';
import { createGistHandlers, type GistControl } from './gist-handlers';
import type { ScheduledOutcome } from './gist-scheduler';
import { INITIAL_GIST_STATE, loadGistState, saveGistState } from './gist-state-store';
import { recordLostNotes } from './note-conflicts-store';

const testDb = setupTestDb();

const SYNCED: ScheduledOutcome = {
  status: 'synced',
  pushed: true,
  written: 2,
  conflicts: 0,
  repairs: 0,
  attempts: 1,
};

const PROBED = {
  backup: {
    gistUrl: 'https://gist.github.com/example-user/abc123',
    savedAt: at(1),
    counts: { tags: 3, notes: 1, links: 0, savedRepos: 2, folders: 1, repoTags: 4, followUps: 0 },
    revisions: 4,
  },
  syncOn: false,
  localEmpty: true,
};

function control(overrides: Partial<GistControl> = {}): GistControl {
  return {
    runNow: vi.fn(() => Promise.resolve(SYNCED)),
    enable: vi.fn(async () => {
      await saveGistState(testDb(), {
        ...INITIAL_GIST_STATE,
        enabled: true,
        phase: 'idle',
        gistId: 'abc123',
        htmlUrl: 'https://gist.github.com/example-user/abc123',
        lastSyncedAt: at(1),
      });
      return SYNCED;
    }),
    disable: vi.fn(() => saveGistState(testDb(), INITIAL_GIST_STATE).then(() => undefined)),
    deleteGist: vi.fn(() => Promise.resolve({ success: true as const, data: undefined })),
    restoreBackup: vi.fn(() =>
      saveGistState(testDb(), INITIAL_GIST_STATE).then(() => ({
        success: true as const,
        data: undefined,
      })),
    ),
    findBackup: vi.fn(() => Promise.resolve({ success: true as const, data: PROBED })),
    restore: vi.fn(() => Promise.resolve(SYNCED)),
    ...overrides,
  };
}

function router(gist: GistControl = control()) {
  const db = testDb();
  const deps = testStoreDeps(db);
  deps.clock.set(Date.parse(at(10)));
  return appRouter(createGistHandlers({ control: gist, db, storeDeps: deps }));
}

describe('the Gist sync messages', () => {
  it('answers the state of a device that never turned the sync on', async () => {
    const answer = await ask(router(), DASHBOARD_SENDER, 'gist/status', {});

    expect(answer).toEqual({
      success: true,
      data: {
        status: {
          enabled: false,
          phase: 'off',
          gistUrl: null,
          lastSyncedAt: null,
          lastAttemptAt: null,
          lastError: null,
          nearLimit: false,
          repairNotice: null,
          skippedRecords: 0,
          clampedRecords: 0,
          waitingNotes: [],
          waitingNoteCount: 0,
          unwritableNotes: [],
          duplicateGists: 0,
          massDelete: null,
          conflicts: 0,
        },
      },
    });
  });

  it('enables only with the acknowledgement of the warning, and answers the new state', async () => {
    const gist = control();
    const app = router(gist);

    const refused = await ask(app, DASHBOARD_SENDER, 'gist/enable', {});
    const enabled = await ask(app, DASHBOARD_SENDER, 'gist/enable', {
      acknowledgedSecretNotPrivate: true,
    });

    expect(refused).toEqual({ success: false, error: 'errors.messaging.invalid' });
    expect(gist.enable).toHaveBeenCalledTimes(1);
    expect(enabled).toMatchObject({
      success: true,
      data: {
        outcome: SYNCED,
        status: { enabled: true, gistUrl: 'https://gist.github.com/example-user/abc123' },
      },
    });
  });

  it('refuses every Gist message from a github.com page', async () => {
    const gist = control();
    const app = router(gist);

    for (const type of [
      'gist/status',
      'gist/enable',
      'gist/syncNow',
      'gist/conflicts',
      'gist/restore',
    ]) {
      const payload = type === 'gist/enable' ? { acknowledgedSecretNotPrivate: true } : {};
      expect(await ask(app, githubSender('/example-org/tool'), type, payload)).toEqual({
        success: false,
        error: 'errors.messaging.forbidden',
      });
    }
    expect(gist.enable).not.toHaveBeenCalled();
    expect(gist.restore).not.toHaveBeenCalled();
  });

  // Review F1: the restore asks no acknowledgement, and takes no field at all.
  it('restores the backup gist and answers the outcome, a refusal too, with the state', async () => {
    const refusal = { status: 'refused', reason: 'not-empty' } as const;
    const gist = control({ restore: vi.fn(() => Promise.resolve(refusal)) });
    const app = router(gist);

    const answer = await ask(app, DASHBOARD_SENDER, 'gist/restore', {});
    const extra = await ask(app, DASHBOARD_SENDER, 'gist/restore', {
      acknowledgedSecretNotPrivate: true,
    });

    expect(answer).toMatchObject({
      success: true,
      data: { outcome: refusal, status: { enabled: false } },
    });
    expect(extra).toMatchObject({ success: false });
    expect(gist.restore).toHaveBeenCalledTimes(1);
  });

  it('shows the gist page only on gist.github.com (security review L4)', async () => {
    await saveGistState(testDb(), {
      ...INITIAL_GIST_STATE,
      enabled: true,
      phase: 'idle',
      gistId: 'abc123',
      htmlUrl: 'https://evil.example.test/abc123',
    });

    const answer = await ask(router(), DASHBOARD_SENDER, 'gist/status', {});

    expect(answer).toMatchObject({ success: true, data: { status: { gistUrl: null } } });
  });

  it('lets one run through only for the stopped plan the user confirms (re-review N3)', async () => {
    const gist = control({
      runNow: vi.fn(async () => {
        expect((await loadGistState(testDb())).allowMassDeleteToken).toBe('w1:{"notes":60}');
        return SYNCED;
      }),
    });
    const app = router(gist);
    const nothing = await ask(app, DASHBOARD_SENDER, 'gist/confirmMassDelete', { token: 'x' });
    await saveGistState(testDb(), {
      ...INITIAL_GIST_STATE,
      enabled: true,
      gistId: 'abc123',
      massDelete: { counts: { notes: 60 }, token: 'w1:{"notes":60}', at: at(1) },
    });

    const refused = await ask(app, DASHBOARD_SENDER, 'gist/confirmMassDelete', {});
    const other = await ask(app, DASHBOARD_SENDER, 'gist/confirmMassDelete', { token: 'w0:{}' });
    const answer = await ask(app, DASHBOARD_SENDER, 'gist/confirmMassDelete', {
      token: 'w1:{"notes":60}',
    });

    expect(nothing).toEqual({ success: false, error: 'errors.gist.nothingToConfirm' });
    expect(refused).toEqual({ success: false, error: 'errors.messaging.invalid' });
    expect(other).toEqual({ success: false, error: 'errors.gist.confirmChanged' });
    expect(answer).toMatchObject({ success: true, data: { outcome: SYNCED } });
    expect(gist.runNow).toHaveBeenCalledTimes(1);
    expect((await loadGistState(testDb())).allowMassDeleteToken).toBeNull();
  });

  it('carries the confirmation on enable, while the sync is off (re-review N9)', async () => {
    const gist = control({
      enable: vi.fn(async () => {
        expect((await loadGistState(testDb())).allowMassDeleteToken).toBe('w1:{"notes":60}');
        return SYNCED;
      }),
    });
    await saveGistState(testDb(), {
      ...INITIAL_GIST_STATE,
      massDelete: { counts: { notes: 60 }, token: 'w1:{"notes":60}', at: at(1) },
    });
    const app = router(gist);

    const other = await ask(app, DASHBOARD_SENDER, 'gist/enable', {
      acknowledgedSecretNotPrivate: true,
      confirmMassDelete: 'w2:{}',
    });
    const answer = await ask(app, DASHBOARD_SENDER, 'gist/enable', {
      acknowledgedSecretNotPrivate: true,
      confirmMassDelete: 'w1:{"notes":60}',
    });

    expect(other).toEqual({ success: false, error: 'errors.gist.confirmChanged' });
    expect(answer).toMatchObject({ success: true, data: { outcome: SYNCED } });
    expect(gist.enable).toHaveBeenCalledTimes(1);
  });

  it('clears the confirmation when no run could use it', async () => {
    const gist = control({ runNow: vi.fn(() => Promise.resolve({ status: 'busy' as const })) });
    await saveGistState(testDb(), {
      ...INITIAL_GIST_STATE,
      enabled: true,
      gistId: 'abc123',
      massDelete: { counts: { notes: 60 }, token: 't', at: at(1) },
    });

    await ask(router(gist), DASHBOARD_SENDER, 'gist/confirmMassDelete', { token: 't' });

    expect((await loadGistState(testDb())).allowMassDeleteToken).toBeNull();
  });

  it('deletes the gist on confirmation, and says why when it cannot (security review L5)', async () => {
    const gist = control();
    const failing = control({
      deleteGist: vi.fn(() =>
        Promise.resolve({ success: false as const, error: 'errors.gist.noGist' as const }),
      ),
    });

    const deleted = await ask(router(gist), DASHBOARD_SENDER, 'gist/deleteGist', {
      confirmed: true,
    });
    const refused = await ask(router(failing), DASHBOARD_SENDER, 'gist/deleteGist', {
      confirmed: true,
    });

    expect(deleted).toMatchObject({ success: true, data: { status: { enabled: false } } });
    expect(gist.deleteGist).toHaveBeenCalledTimes(1);
    expect(refused).toEqual({ success: false, error: 'errors.gist.noGist' });
  });

  it('lists the sync backups without their files, and restores one on confirmation', async () => {
    const db = testDb();
    await db.gistBackups.put({
      id: 'backup-1',
      createdAt: at(1),
      file: { format: 'example' } as never,
      pinned: true,
    });
    const gist = control();
    const app = router(gist);

    const listed = await ask(app, DASHBOARD_SENDER, 'gist/listBackups', {});
    const refused = await ask(app, DASHBOARD_SENDER, 'gist/restoreBackup', { id: 'backup-1' });
    const restored = await ask(app, DASHBOARD_SENDER, 'gist/restoreBackup', {
      id: 'backup-1',
      confirmed: true,
    });
    const foreign = await ask(app, githubSender('/example-org/tool'), 'gist/listBackups', {});

    expect(listed).toEqual({
      success: true,
      data: {
        backups: [{ id: 'backup-1', createdAt: at(1), pinned: true, beforeRestore: false }],
      },
    });
    expect(refused).toEqual({ success: false, error: 'errors.messaging.invalid' });
    expect(restored).toMatchObject({ success: true, data: { status: { enabled: false } } });
    expect(gist.restoreBackup).toHaveBeenCalledWith('backup-1');
    expect(foreign).toEqual({ success: false, error: 'errors.messaging.forbidden' });
  });

  it('syncs now, disables, and clears the repair notice', async () => {
    const gist = control();
    const app = router(gist);
    await saveGistState(testDb(), {
      ...INITIAL_GIST_STATE,
      repairNotice: { count: 2, at: at(1) },
    });

    const now = await ask(app, DASHBOARD_SENDER, 'gist/syncNow', {});
    await ask(app, DASHBOARD_SENDER, 'gist/dismissNotice', {});
    await ask(app, DASHBOARD_SENDER, 'gist/disable', {});

    expect(now).toMatchObject({ success: true, data: { outcome: SYNCED } });
    expect(gist.disable).toHaveBeenCalledTimes(1);
    expect((await loadGistState(testDb())).repairNotice).toBeNull();
  });

  it('lists the conflict copies with the current note and the name, and resolves them', async () => {
    const db = testDb();
    await db.repos.put(sampleRepo({ id: 1, fullName: 'example-org/tool' }));
    await db.notes.put(note(1, 'Edited there', meta(4, 'device-b')));
    const lost = {
      repoId: 1,
      body: 'Edited here',
      lost: { updatedAt: at(3), deviceId: 'device-a' },
      won: { updatedAt: at(4), deviceId: 'device-b' },
    };
    await recordLostNotes(db, [lost], at(5), idSequence('conflict'));
    const app = router();

    const listed = await ask(app, DASHBOARD_SENDER, 'gist/conflicts', {});
    const resolved = await ask(app, DASHBOARD_SENDER, 'gist/resolveConflict', {
      id: 'conflict-1',
      choice: { kind: 'use-copy' },
    });
    const again = await ask(app, DASHBOARD_SENDER, 'gist/resolveConflict', {
      id: 'conflict-1',
      choice: { kind: 'keep-current' },
    });

    expect(listed).toEqual({
      success: true,
      data: {
        total: 1,
        conflicts: [
          {
            id: 'conflict-1',
            repoId: 1,
            fullName: 'example-org/tool',
            body: 'Edited here',
            currentBody: 'Edited there',
            lost: lost.lost,
            won: lost.won,
            detectedAt: at(5),
          },
        ],
      },
    });
    expect(resolved).toEqual({ success: true, data: { remaining: 0 } });
    expect((await db.notes.get(1))?.body).toBe('Edited here');
    expect(again).toEqual({ success: false, error: 'errors.gist.conflictNotFound' });
  });

  it('finds the backup for the restore screens, and says why when it cannot (D62)', async () => {
    const found = control();
    const failing = control({
      findBackup: vi.fn(() =>
        Promise.resolve({ success: false as const, error: 'errors.gist.permission' as const }),
      ),
    });

    const answer = await ask(router(found), DASHBOARD_SENDER, 'gist/findBackup', {});
    const refused = await ask(router(failing), DASHBOARD_SENDER, 'gist/findBackup', {});
    const fromGitHub = await ask(
      router(found),
      githubSender('/example-org/tool'),
      'gist/findBackup',
      {},
    );

    expect(answer).toEqual({ success: true, data: PROBED });
    expect(refused).toEqual({ success: false, error: 'errors.gist.permission' });
    expect(fromGitHub).toEqual({ success: false, error: 'errors.messaging.forbidden' });
    expect(found.findBackup).toHaveBeenCalledTimes(1);
  });

  it('gives the found gist’s page only on gist.github.com (security review L4)', async () => {
    const elsewhere = {
      ...PROBED,
      backup: { ...PROBED.backup, gistUrl: 'https://evil.example.test/abc123' },
    };
    const found = control({
      findBackup: vi.fn(() => Promise.resolve({ success: true as const, data: elsewhere })),
    });

    const answer = await ask(router(found), DASHBOARD_SENDER, 'gist/findBackup', {});

    expect(answer).toMatchObject({ success: true, data: { backup: { gistUrl: null } } });
  });
});
