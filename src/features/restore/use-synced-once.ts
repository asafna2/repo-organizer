// D62, R12: whether this browser ever finished a Gist sync of the stored profile's account, so the
// restore's first step can say a backup exists. The marker and the profile live in storage.local,
// which survives a wiped IndexedDB; the profile is read from there directly, since a lost token
// hides it from useAuthStatus (review F5a). Review F2: it is read again when either changes, for
// the library's "the backup is waiting" alert. Null until it was read.
import { AUTH_PROFILE_KEY } from '@/features/auth/auth-keys';
import { SYNCED_ONCE_KEY, syncedOnceHere } from '@/features/gist-sync/synced-once';
import { useStoredFact } from './use-stored-fact';

const KEYS = [SYNCED_ONCE_KEY, AUTH_PROFILE_KEY] as const;

const read = (): Promise<boolean> => syncedOnceHere();

export function useSyncedOnce(): boolean | null {
  return useStoredFact(read, KEYS);
}
