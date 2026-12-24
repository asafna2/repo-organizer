// D62, review F2: one decision for where a user lands, from local facts that need no token: the
// token's state, whether the Gist sync is known to be off, whether this device holds any
// user-data record (tombstones too, user-records.ts), and whether the synced-once marker names
// the stored profile's login (synced-once.ts). OnboardingRoute and the library's alerts use it.
// - `renew`: a token that can no longer be read, on a device that still holds data: renewing it
//   is all that is missing (`#/onboarding/renew`).
// - `restore`: the same on a device without data: the restore wizard at its token step.
// - `restorable`: a connected device without data whose sync is off, where this account's backup
//   was made: `#/onboarding` opens the restore at its backup step, which looks again, and the
//   library says the backup is waiting on GitHub.
// - `regular`: everything else, as before.
import type { AuthStatus } from '@/features/auth/use-auth-status';

export type TokenFact = 'connected' | 'lost' | 'missing';
export type Landing = 'renew' | 'restore' | 'restorable' | 'regular';

export interface LandingFacts {
  readonly token: TokenFact;
  /** The Gist sync is known to be off. */
  readonly syncOff: boolean;
  /** This device holds a user-data record, a tombstone too. */
  readonly hasRecords: boolean;
  /** The synced-once marker names the stored profile's login. */
  readonly markerMatches: boolean;
}

export function landingOf(facts: LandingFacts): Landing {
  if (facts.token === 'lost') {
    return facts.hasRecords ? 'renew' : 'restore';
  }
  const restorable =
    facts.token === 'connected' && facts.syncOff && !facts.hasRecords && facts.markerMatches;
  return restorable ? 'restorable' : 'regular';
}

/** The token fact of the auth state (useAuthStatus); null while it loads. */
export function tokenFactOf(status: AuthStatus, lost: boolean): TokenFact | null {
  if (status === 'loading') {
    return null;
  }
  if (status === 'connected') {
    return 'connected';
  }
  return lost ? 'lost' : 'missing';
}
