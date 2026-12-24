import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import { TEST_API } from '../../../tests/msw/handlers/github-rest';
import { setupGistServer, type GistServer } from '../../../tests/support/gist-server';
import { connectGistToken } from '../../../tests/support/gist-ui';
import { createSyncLock } from '@/features/corpus/sync-lock';
import { GIST_DESCRIPTION } from '@/features/github-api/gist-api';
import { getDb } from '@/shared/db/db';
import { gistControl } from './gist-control';
import { META_FILE } from './gist-payload';
import { createGistScheduler } from './gist-scheduler';
import { INITIAL_GIST_STATE, saveGistState } from './gist-state-store';
import { RESTORING_KEY } from './restoring-marker';
import { SYNCED_ONCE_KEY } from './synced-once';

// D62, review F5a: the synced-once marker promises a backup, so deleting the gist forgets it.
// Turning the sync off keeps it: the gist, and the backup in it, stay on GitHub. Review round 2
// M1: the marker of a restore that stopped halfway goes with the deleted gist too.

let server: GistServer;

function control() {
  const scheduler = createGistScheduler({
    alarms: fakeBrowser.alarms,
    lock: createSyncLock({ name: `gist-control-${crypto.randomUUID()}` }),
  });
  return gistControl(scheduler);
}

async function marker(key = SYNCED_ONCE_KEY): Promise<unknown> {
  return (await fakeBrowser.storage.local.get(key))[key];
}

beforeEach(async () => {
  vi.stubEnv('WXT_GITHUB_API_BASE', TEST_API);
  vi.spyOn(fakeBrowser.runtime, 'getManifest').mockReturnValue({
    manifest_version: 3,
    name: 'Repo Organizer for GitHub',
    version: '0.1.0',
  });
  server = setupGistServer();
  await connectGistToken();
  const id = server.seed({ description: GIST_DESCRIPTION, files: { [META_FILE]: '{}' } });
  await saveGistState(getDb(), { ...INITIAL_GIST_STATE, enabled: true, phase: 'idle', gistId: id });
  await fakeBrowser.storage.local.set({
    [SYNCED_ONCE_KEY]: { login: 'example-user' },
    [RESTORING_KEY]: { gistId: id },
  });
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('gistControl and the synced-once marker', () => {
  it('forgets the marker once the gist was deleted', async () => {
    expect(await control().deleteGist()).toEqual({ success: true, data: undefined });

    expect(server.ids()).toEqual([]);
    expect(await marker()).toBeUndefined();
    expect(await marker(RESTORING_KEY)).toBeUndefined();
  });

  it('keeps the marker when the gist could not be deleted', async () => {
    server.failWith(500);

    expect((await control().deleteGist()).success).toBe(false);

    expect(await marker()).toEqual({ login: 'example-user' });
    expect(await marker(RESTORING_KEY)).toBeDefined();
  });

  it('keeps the marker when the sync is turned off, since the gist stays', async () => {
    await control().disable();

    expect(await marker()).toEqual({ login: 'example-user' });
  });
});
