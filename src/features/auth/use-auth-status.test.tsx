// D62: the restore wizard starts where a token is stored but can no longer be read back, as after
// the extension's IndexedDB (and with it the key) was wiped; a first-time user has no token at all.
import { renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import { TEST_TOKEN } from '../../../tests/support/github-client';
import { getDb } from '@/shared/db/db';
import { AUTH_TOKEN_KEY, parseToken } from './token-schema';
import { createTokenStore } from './token-store';
import { useAuthStatus } from './use-auth-status';

async function saveToken(): Promise<void> {
  const token = parseToken(TEST_TOKEN);
  if (!token.success) {
    throw new Error('The test token does not parse.');
  }
  await createTokenStore().saveToken(token.data);
}

beforeEach(async () => {
  fakeBrowser.reset();
  await getDb().meta.delete('obfuscationKey');
});

describe('useAuthStatus', () => {
  it('reads a first-time user as missing, not lost', async () => {
    const { result } = renderHook(() => useAuthStatus());

    await waitFor(() => {
      expect(result.current.status).toBe('missing');
    });
    expect(result.current.lost).toBe(false);
  });

  it('reads a readable token as connected, not lost', async () => {
    await saveToken();

    const { result } = renderHook(() => useAuthStatus());

    await waitFor(() => {
      expect(result.current.status).toBe('connected');
    });
    expect(result.current.lost).toBe(false);
  });

  it('reads a stored token whose key is gone as missing and lost', async () => {
    await saveToken();
    await getDb().meta.delete('obfuscationKey');

    const { result } = renderHook(() => useAuthStatus());

    await waitFor(() => {
      expect(result.current.lost).toBe(true);
    });
    expect(result.current.status).toBe('missing');
    expect(result.current.profile).toBeNull();
  });

  it('is no longer lost once a new token is saved', async () => {
    await fakeBrowser.storage.local.set({ [AUTH_TOKEN_KEY]: { v: 9 } });
    const { result } = renderHook(() => useAuthStatus());
    await waitFor(() => {
      expect(result.current.lost).toBe(true);
    });

    await saveToken();

    await waitFor(() => {
      expect(result.current.status).toBe('connected');
    });
    expect(result.current.lost).toBe(false);
  });
});
