import { describe, expect, it, vi } from 'vitest';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import { createLogger } from '@/shared/logger';
import { SYNCED_ONCE_KEY, markSyncedOnce, readSyncedOnce } from './synced-once';

describe('the synced-once marker (D62)', () => {
  it('reads false until a sync succeeded, then true', async () => {
    expect(await readSyncedOnce()).toBe(false);

    await markSyncedOnce();

    expect(await readSyncedOnce()).toBe(true);
    expect(await fakeBrowser.storage.local.get(SYNCED_ONCE_KEY)).toEqual({
      [SYNCED_ONCE_KEY]: true,
    });
  });

  it('writes only when the marker is not set yet', async () => {
    await markSyncedOnce();
    const set = vi.spyOn(fakeBrowser.storage.local, 'set');

    await markSyncedOnce();

    expect(set).not.toHaveBeenCalled();
  });

  it('reads any other stored value as not set', async () => {
    await fakeBrowser.storage.local.set({ [SYNCED_ONCE_KEY]: 'yes' });

    expect(await readSyncedOnce()).toBe(false);
  });

  it('never throws when storage refuses: a read gives false, a write leaves a diagnostic', async () => {
    const broken = {
      get: () => Promise.reject(new Error('quota')),
      set: () => Promise.reject(new Error('quota')),
    };
    const logger = createLogger({ dev: false });

    expect(await readSyncedOnce(broken)).toBe(false);
    await expect(markSyncedOnce(broken, logger)).resolves.toBeUndefined();
    expect(logger.entries()[0]).toMatchObject({ level: 'warn', context: { key: SYNCED_ONCE_KEY } });
  });
});
