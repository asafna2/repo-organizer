// D62, review F2: the landing of landing.ts, kept live. Whether this device holds any user-data
// record follows Dexie's liveQuery (a failed read counts as holding data, so nothing is offered
// on a guess); the marker follows storage.local (use-synced-once.ts); the Gist state is the
// caller's, so a page asks gist/status once. Each fact is waited for only where the rule needs
// it: none without a token, the records for a lost one, all three for a connected one.
import { liveQuery } from 'dexie';
import { useEffect, useState } from 'react';
import { hasUserRecords } from '@/features/gist-sync/user-records';
import type { GistStatusState } from '@/features/gist-ui/use-gist-status';
import { getDb, type RepoOrganizerDb } from '@/shared/db/db';
import { landingOf, type Landing, type TokenFact } from './landing';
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
  readonly markerMatches: boolean | null;
  readonly gist: GistStatusState;
}

function isKnown({ token, hasRecords, markerMatches, gist }: Known): boolean {
  if (token === null || token === 'missing') {
    return token !== null;
  }
  if (hasRecords === null) {
    return false;
  }
  const gistRead = gist.status !== null || gist.error !== null;
  return token === 'lost' || (gistRead && markerMatches !== null);
}

/** Where this user lands; null until the facts the rule needs are read. */
export function useLanding(token: TokenFact | null, gist: GistStatusState): Landing | null {
  const hasRecords = useHasRecords();
  const markerMatches = useSyncedOnce();
  if (token === null || !isKnown({ token, hasRecords, markerMatches, gist })) {
    return null;
  }
  return landingOf({
    token,
    syncOff: gist.status?.enabled === false,
    hasRecords: hasRecords === true,
    markerMatches: markerMatches === true,
  });
}
