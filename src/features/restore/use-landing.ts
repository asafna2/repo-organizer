// D62, review F2: the landing of landing.ts, kept live. Whether this device holds any user-data
// record follows Dexie's liveQuery (a failed read counts as holding data, so nothing is offered
// on a guess); the marker follows storage.local (use-synced-once.ts); the Gist state is the
// caller's, so a page asks gist/status once. Each fact is waited for only where the rule needs
// it: none without a token, the records for a lost one, all three for a connected one. Review
// round 2 M1: the restoring marker (use-restoring.ts) is waited for when records are found, and
// for a lost token the Gist state too when the marker is there.
import { liveQuery } from 'dexie';
import { useEffect, useState } from 'react';
import { hasUserRecords } from '@/features/gist-sync/user-records';
import type { GistStatusState } from '@/features/gist-ui/use-gist-status';
import { getDb, type RepoOrganizerDb } from '@/shared/db/db';
import { landingOf, type Landing, type TokenFact } from './landing';
import { useRestoring } from './use-restoring';
import { useSyncedOnce } from './use-synced-once';

/** Whether this device holds any user-data record; null until the first read. */
export function useHasRecords(db: RepoOrganizerDb = getDb()): boolean | null {
  const [has, setHas] = useState<boolean | null>(null);
  useEffect(() => {
    const subscription = liveQuery(() => hasUserRecords(db)).subscribe({
      next: setHas,
      error: () => {
        setHas(true);
      },
    });
    return () => {
      subscription.unsubscribe();
    };
  }, [db]);
  return has;
}

interface Known {
  readonly token: TokenFact | null;
  readonly hasRecords: boolean | null;
  readonly restoring: boolean | null;
  readonly markerMatches: boolean | null;
  readonly gist: GistStatusState;
}

function isKnown({ token, hasRecords, restoring, markerMatches, gist }: Known): boolean {
  if (token === null || token === 'missing') {
    return token !== null;
  }
  if (hasRecords === null || (hasRecords && restoring === null)) {
    return false;
  }
  const gistRead = gist.status !== null || gist.error !== null;
  if (token === 'lost') {
    // Whether the sync is off matters only for the records a halfway restore left here.
    return gistRead || !(hasRecords && restoring === true);
  }
  return gistRead && markerMatches !== null;
}

/** Where this user lands; null until the facts the rule needs are read. */
export function useLanding(token: TokenFact | null, gist: GistStatusState): Landing | null {
  const hasRecords = useHasRecords();
  const restoring = useRestoring();
  const markerMatches = useSyncedOnce();
  if (token === null || !isKnown({ token, hasRecords, restoring, markerMatches, gist })) {
    return null;
  }
  return landingOf({
    token,
    syncOff: gist.status?.enabled === false,
    hasRecords: hasRecords === true,
    markerMatches: markerMatches === true,
    restoring: restoring === true,
    neverSynced: gist.status?.lastSyncedAt === null,
  });
}
