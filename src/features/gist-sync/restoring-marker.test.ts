import { describe, expect, it, vi } from 'vitest';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import { createLogger } from '@/shared/logger';
import {
  RESTORING_KEY,
  clearRestoring,
  markRestoring,
  readRestoring,
  restoringHere,
} from './restoring-marker';

// D62, review round 2 M1: the marker of a restore that stopped halfway names the gist it took in,
// so "Restore everything" may run again over the records that restore saved on this device.

const failing = {
  get: () => Promise.reject(new Error('storage is gone')),
  set: () => Promise.reject(new Error('storage is gone')),
  remove: () => Promise.reject(new Error('storage is gone')),
};

describe('the restoring marker', () => {
  it('names the gist a restore took in until it is cleared', async () => {
    expect(await readRestoring()).toBeNull();
    expect(await restoringHere()).toBe(false);

    await markRestoring('abc123');

    expect(await readRestoring()).toBe('abc123');
    expect(await restoringHere()).toBe(true);

    await clearRestoring();

    expect(await readRestoring()).toBeNull();
    expect((await fakeBrowser.storage.local.get(RESTORING_KEY))[RESTORING_KEY]).toBeUndefined();
  });

  it.each([
    ['a value that is no marker', true],
    ['a marker without a gist id', {}],
    ['a gist id that is not one', { gistId: '../gists' }],
    ['a marker with more in it', { gistId: 'abc123', login: 'example-user' }],
  ])('counts %s as none', async (_case, value) => {
    await fakeBrowser.storage.local.set({ [RESTORING_KEY]: value });

    expect(await readRestoring()).toBeNull();
    expect(await restoringHere()).toBe(false);
  });

  it('counts a read that fails as none, and never fails on a write or a clear', async () => {
    const log = createLogger({ dev: false });
    const warn = vi.spyOn(log, 'warn');

    expect(await readRestoring(failing)).toBeNull();
    await expect(markRestoring('abc123', failing, log)).resolves.toBeUndefined();
    await expect(clearRestoring(failing, log)).resolves.toBeUndefined();

    expect(warn).toHaveBeenCalledTimes(2);
    expect(JSON.stringify(warn.mock.calls)).not.toContain('abc123');
  });
});
