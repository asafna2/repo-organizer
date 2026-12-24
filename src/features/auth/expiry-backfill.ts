// D62, R9: a profile saved before the extension read the token's expiry has none (`expiresAt`
// undefined). The library asks GitHub once (`GET /user` with the stored token) and saves the
// answer into the profile, null for a token without an expiry, so a user who connected earlier
// gets the renewal reminder without connecting again. A failed ask changes nothing and is asked
// on the next visit; an answer for another account, or a profile that got an expiry meanwhile
// (a new token), is left alone. Review F5c: the profile is read again just before the write, and
// written only while its verifiedAt is the one of the token that asked, since every token save
// sets it anew.
import { useEffect, useRef } from 'react';
import type { GitHubClient } from '@/features/github-api/http-client';
import { restUserSchema } from '@/features/github-api/schemas';
import { loadStoredClient } from './stored-client';
import type { AuthProfile } from './token-schema';
import { createTokenStore, type TokenStore } from './token-store';

export interface BackfillDeps {
  readonly loadClient: () => Promise<GitHubClient | null>;
  readonly store: Pick<TokenStore, 'loadProfile' | 'saveProfile'>;
}

/** The stored profile while it still lacks an expiry, or null. */
async function profileWithoutExpiry(deps: BackfillDeps): Promise<AuthProfile | null> {
  const loaded = await deps.store.loadProfile();
  return loaded.success && loaded.data !== null && loaded.data.expiresAt === undefined
    ? loaded.data
    : null;
}

export async function backfillExpiry(
  deps: BackfillDeps = { loadClient: loadStoredClient, store: createTokenStore() },
): Promise<void> {
  const before = await profileWithoutExpiry(deps);
  const client = before === null ? null : await deps.loadClient();
  if (before === null || client === null) {
    return;
  }
  const user = await client.getJson('/user', restUserSchema);
  if (!user.success) {
    return;
  }
  const profile = await profileWithoutExpiry(deps);
  const sameToken = profile !== null && profile.verifiedAt === before.verifiedAt;
  if (!sameToken || profile.login !== user.data.data.login) {
    return;
  }
  await deps.store.saveProfile({ ...profile, expiresAt: user.data.tokenExpiresAt });
}

/** Asks once per mount, while the connected profile lacks an expiry. */
export function useExpiryBackfill(profile: AuthProfile | null): void {
  const asked = useRef(false);
  const missing = profile !== null && profile.expiresAt === undefined;
  useEffect(() => {
    if (missing && !asked.current) {
      asked.current = true;
      void backfillExpiry();
    }
  }, [missing]);
}
