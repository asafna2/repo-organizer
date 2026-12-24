// D62, review F2: one decision for where a user lands, from local facts that need no token: the
// token's state, whether the Gist sync is known to be off, whether this device holds any
// user-data record (tombstones too, user-records.ts), and whether the synced-once marker names
// the stored profile's login (synced-once.ts). OnboardingRoute and the library's alerts use it.
// Review round 2 M1: with the sync off, the records a restore saved before it stopped halfway
// (restoring-marker.ts) are no data of this device's own, so the restore leads back to finish.
// - `renew`: a token that can no longer be read, on a device that still holds data: renewing it
//   is all that is missing (`#/onboarding/renew`).
// - `restore`: the same on a device without data: the restore wizard at its token step.
// - `restorable`: a connected device without data whose sync is off, where this account's backup
//   was made: `#/onboarding` opens the restore at its backup step, which looks again, and the
//   library says the backup is waiting on GitHub.
// - `mergeable` (review round 2 M3): the same backup waits, but the device gained records of its
//   own since its Gist state was wiped (that state holds no sync at all; turning the sync off by
//   hand keeps the time of the last one). The restore is not for it: the library says the backup
//   is waiting and leads to the settings, whose enable takes the gist in with those records after
//   its acknowledgement. `#/onboarding` starts as for `regular`.
// - `regular`: everything else, as before.
import type { AuthStatus } from '@/features/auth/use-auth-status';

export type TokenFact = 'connected' | 'lost' | 'missing';
export type Landing = 'renew' | 'restore' | 'restorable' | 'mergeable' | 'regular';

export interface LandingFacts {
  readonly token: TokenFact;
  /** The Gist sync is known to be off. */
  readonly syncOff: boolean;
  /** This device holds a user-data record, a tombstone too. */
  readonly hasRecords: boolean;
  /** The synced-once marker names the stored profile's login. */
  readonly markerMatches: boolean;
  /** A restore that stopped halfway left its records here (restoring-marker.ts). */
  readonly restoring: boolean;
  /** The Gist state holds no sync at all (no lastSyncedAt): it was wiped, or none ever ran. */
  readonly neverSynced: boolean;
}

/** Records of this device's own: not those of a halfway restore while the sync is off. */
function ownRecords({ hasRecords, restoring, syncOff }: LandingFacts): boolean {
  return hasRecords && !(restoring && syncOff);
}

export function landingOf(facts: LandingFacts): Landing {
  const hasRecords = ownRecords(facts);
  if (facts.token === 'lost') {
    return hasRecords ? 'renew' : 'restore';
  }
  if (facts.token !== 'connected' || !facts.syncOff || !facts.markerMatches) {
    return 'regular';
  }
  if (!hasRecords) {
    return 'restorable';
  }
  return facts.neverSynced ? 'mergeable' : 'regular';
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
