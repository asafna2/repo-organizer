import { renderHook, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import { gistStatus } from '../../../tests/support/gist-ui';
import { tag } from '../../../tests/support/sync-data';
import { AUTH_PROFILE_KEY } from '@/features/auth/auth-keys';
import { RESTORING_KEY } from '@/features/gist-sync/restoring-marker';
import { SYNCED_ONCE_KEY } from '@/features/gist-sync/synced-once';
import type { GistStatusState } from '@/features/gist-ui/use-gist-status';
import { getDb } from '@/shared/db/db';
import { useHasRecords, useLanding } from './use-landing';

// D62, review F2: whether this device holds any user-data record, kept live for the landing. A
// read that fails counts as holding data, so the restore is never offered on a guess.

afterEach(async () => {
  vi.restoreAllMocks();
  await getDb().tags.clear();
});

describe('useHasRecords', () => {
  it('follows the records of this device', async () => {
    const { result } = renderHook(() => useHasRecords(getDb()));
    await waitFor(() => {
      expect(result.current).toBe(false);
    });

    await getDb().tags.put(tag('t-1', 'React'));

    await waitFor(() => {
      expect(result.current).toBe(true);
    });
  });

  it('counts a read that failed as data', async () => {
    vi.spyOn(getDb().tags, 'limit').mockImplementation(() => {
      throw new Error('Broken');
    });

    const { result } = renderHook(() => useHasRecords(getDb()));

    await waitFor(() => {
      expect(result.current).toBe(true);
    });
  });
});

// Review round 2 M1: the records a restore saved here before its write to GitHub failed are not
// this device's own while the sync is off, so the restore leads back and can finish.
describe('useLanding after a restore that stopped halfway', () => {
  const syncOff: GistStatusState = {
    status: gistStatus(),
    error: null,
    setStatus: () => undefined,
    refresh: () => undefined,
  };

  async function halfway(): Promise<void> {
    await fakeBrowser.storage.local.set({
      [AUTH_PROFILE_KEY]: { login: 'example-user', verifiedAt: '2026-12-24T09:00:00.000Z' },
      [SYNCED_ONCE_KEY]: { login: 'example-user' },
      [RESTORING_KEY]: { gistId: 'abc123' },
    });
    await getDb().tags.put(tag('t-1', 'React'));
  }

  it('leads back to the backup until the marker is gone', async () => {
    await halfway();
    const { result } = renderHook(() => useLanding('connected', syncOff));

    await waitFor(() => {
      expect(result.current).toBe('restorable');
    });

    await fakeBrowser.storage.local.remove(RESTORING_KEY);

    // The records are this device's own then; its wiped state leaves the backup to the settings.
    await waitFor(() => {
      expect(result.current).toBe('mergeable');
    });
  });

  it('waits for the Gist state before it tells those records apart for a lost token', async () => {
    await halfway();
    const loading: GistStatusState = { ...syncOff, status: null };
    const { result, rerender } = renderHook(({ gist }) => useLanding('lost', gist), {
      initialProps: { gist: loading },
    });

    await new Promise((resolve) => {
      setTimeout(resolve, 50);
    });
    expect(result.current).toBeNull();

    rerender({ gist: syncOff });

    await waitFor(() => {
      expect(result.current).toBe('restore');
    });
  });

  it('renews a lost token at once when the records are this device’s own', async () => {
    await getDb().tags.put(tag('t-1', 'React'));
    const loading: GistStatusState = { ...syncOff, status: null };
    const { result } = renderHook(() => useLanding('lost', loading));

    await waitFor(() => {
      expect(result.current).toBe('renew');
    });
  });

  it('restores from the token step when the token was lost', async () => {
    await halfway();
    const { result } = renderHook(() => useLanding('lost', syncOff));

    await waitFor(() => {
      expect(result.current).toBe('restore');
    });
  });
});
