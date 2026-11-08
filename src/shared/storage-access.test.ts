// Security review L1: content scripts can read and write storage.local by default, and a
// compromised github.com renderer could change the token, the profile or the settings there. At
// every worker start the background limits storage.local to trusted contexts (the extension's
// pages and worker) where the browser can; elsewhere (Firefox, A15) it records why it cannot.
import { describe, expect, it, vi } from 'vitest';
import { createLogger } from '@/shared/logger';
import { restrictToTrustedContexts, type AccessLevelArea } from './storage-access';

const quiet = () => createLogger({ dev: false });

describe('restrictToTrustedContexts', () => {
  it('limits the area to trusted contexts where the browser can', async () => {
    const setAccessLevel = vi.fn(() => Promise.resolve());

    expect(await restrictToTrustedContexts({ setAccessLevel }, quiet())).toBe('restricted');
    expect(setAccessLevel).toHaveBeenCalledWith({ accessLevel: 'TRUSTED_CONTEXTS' });
  });

  it('says so where the browser has no setAccessLevel', async () => {
    const log = quiet();
    const info = vi.spyOn(log, 'info');

    expect(await restrictToTrustedContexts({}, log)).toBe('unsupported');
    expect(info).toHaveBeenCalledOnce();
  });

  it.each([
    [
      'rejects',
      (): AccessLevelArea => ({ setAccessLevel: () => Promise.reject(new Error('denied')) }),
    ],
    [
      'throws',
      (): AccessLevelArea => ({
        setAccessLevel: () => {
          throw new Error('not here');
        },
      }),
    ],
  ])('reports a failure when the browser %s, and never throws', async (_label, area) => {
    const log = quiet();
    const warn = vi.spyOn(log, 'warn');

    expect(await restrictToTrustedContexts(area(), log)).toBe('failed');
    expect(warn).toHaveBeenCalledOnce();
  });
});
