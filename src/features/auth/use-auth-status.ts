// Whether a token is connected, and the verified profile, for the dashboard routes and the
// settings page. It follows storage.onChanged, so connecting or disconnecting on one page shows
// on every page. Disconnecting forgets the token and the profile, then stops a running sync
// (security review L6), so no request with the old token goes out after it.
import { useCallback, useEffect, useState } from 'react';
import { browser } from 'wxt/browser';
import { sendMessage } from '@/shared/messaging/client';
import { AUTH_PROFILE_KEY, AUTH_TOKEN_KEY, type AuthProfile } from './token-schema';
import { createTokenStore } from './token-store';

export type AuthStatus = 'loading' | 'missing' | 'connected';

export interface AuthState {
  readonly status: AuthStatus;
  readonly profile: AuthProfile | null;
  /** Forgets the token; resolves false when storage refused. */
  readonly disconnect: () => Promise<boolean>;
}

interface Snapshot {
  readonly status: AuthStatus;
  readonly profile: AuthProfile | null;
}

async function readAuth(): Promise<Snapshot> {
  const store = createTokenStore();
  const token = await store.loadToken();
  const profile = await store.loadProfile();
  const connected = token.success && token.data !== null;
  return {
    status: connected ? 'connected' : 'missing',
    profile: connected && profile.success ? profile.data : null,
  };
}

export function useAuthStatus(): AuthState {
  const [snapshot, setSnapshot] = useState<Snapshot>({ status: 'loading', profile: null });

  useEffect(() => {
    let live = true;
    const reload = (): void => {
      void readAuth().then((next) => {
        if (live) {
          setSnapshot(next);
        }
      });
    };
    const listener = (changes: Record<string, unknown>, area: string): void => {
      if (area === 'local' && (AUTH_TOKEN_KEY in changes || AUTH_PROFILE_KEY in changes)) {
        reload();
      }
    };
    reload();
    browser.storage.onChanged.addListener(listener);
    return () => {
      live = false;
      browser.storage.onChanged.removeListener(listener);
    };
  }, []);

  const disconnect = useCallback(async () => {
    const cleared = await createTokenStore().clearToken();
    await sendMessage('sync/cancel', {});
    setSnapshot(await readAuth());
    return cleared.success;
  }, []);

  return { ...snapshot, disconnect };
}
