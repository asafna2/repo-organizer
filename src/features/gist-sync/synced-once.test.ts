import { describe, expect, it, vi } from 'vitest';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import { AUTH_PROFILE_KEY } from '@/features/auth/auth-keys';
import { createLogger } from '@/shared/logger';
import { SYNCED_ONCE_KEY, clearSyncedOnce, markSyncedOnce, syncedOnceHere } from './synced-once';

// D62, review F5a: the marker names the account whose Gist sync succeeded in this browser
// profile, so the restore can say a backup of the connected account exists before it asks GitHub.

async function connectAs(login: string): Promise<void> {
  await fakeBrowser.storage.local.set({
    [AUTH_PROFILE_KEY]: {
      login,
      verifiedAt: '2026-12-24T09:00:00.000Z',
      canReadPrivate: true,
      canWriteStars: false,
      canGists: true,
      canLists: false,
      expiresAt: null,
    },
  });
}

async function stored(): Promise<unknown> {
  return (await fakeBrowser.storage.local.get(SYNCED_ONCE_KEY))[SYNCED_ONCE_KEY];
}

describe('the synced-once marker (D62)', () => {
  it('names the login of the stored profile once a sync succeeded', async () => {
    await connectAs('example-user');
    expect(await syncedOnceHere()).toBe(false);

    await markSyncedOnce();

    expect(await stored()).toEqual({ login: 'example-user' });
    expect(await syncedOnceHere()).toBe(true);
  });

  it('holds only for the account it names, in any letter case', async () => {
    await connectAs('example-user');
    await markSyncedOnce();

    await connectAs('Example-User');
    expect(await syncedOnceHere()).toBe(true);
    await connectAs('someone-else');
    expect(await syncedOnceHere()).toBe(false);
    await markSyncedOnce();
    expect(await stored()).toEqual({ login: 'someone-else' });
  });

  it('writes only when it does not name the login yet', async () => {
    await connectAs('example-user');
    await markSyncedOnce();
    const set = vi.spyOn(fakeBrowser.storage.local, 'set');

    await markSyncedOnce();

    expect(set).not.toHaveBeenCalled();
  });

  it('sets nothing without a profile', async () => {
    await markSyncedOnce();

    expect(await stored()).toBeUndefined();
  });

  it('reads the flag of before, or a broken value, as not set', async () => {
    await connectAs('example-user');
    await fakeBrowser.storage.local.set({ [SYNCED_ONCE_KEY]: true });
    expect(await syncedOnceHere()).toBe(false);

    await fakeBrowser.storage.local.set({ [SYNCED_ONCE_KEY]: { login: 5 } });
    expect(await syncedOnceHere()).toBe(false);
  });

  it('is forgotten when cleared', async () => {
    await connectAs('example-user');
    await markSyncedOnce();

    await clearSyncedOnce();

    expect(await stored()).toBeUndefined();
    expect(await syncedOnceHere()).toBe(false);
  });

  it('never throws when storage refuses: a read gives false, a write leaves a diagnostic', async () => {
    const refuse = () => Promise.reject(new Error('quota'));
    const broken = { get: refuse, set: refuse, remove: refuse };
    const logger = createLogger({ dev: false });

    expect(await syncedOnceHere(broken)).toBe(false);
    await expect(markSyncedOnce(broken, logger)).resolves.toBeUndefined();
    await expect(clearSyncedOnce(broken, logger)).resolves.toBeUndefined();
    expect(logger.entries().map((entry) => entry.context)).toEqual([
      { key: SYNCED_ONCE_KEY },
      { key: SYNCED_ONCE_KEY },
    ]);
  });
});
