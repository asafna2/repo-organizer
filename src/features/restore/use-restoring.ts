// D62, review round 2 M1: whether a restore that stopped halfway left its records on this device
// (restoring-marker.ts), read again when the marker changes. Null until it was read.
import { RESTORING_KEY, restoringHere } from '@/features/gist-sync/restoring-marker';
import { useStoredFact } from './use-stored-fact';

const KEYS = [RESTORING_KEY] as const;

const read = (): Promise<boolean> => restoringHere();

export function useRestoring(): boolean | null {
  return useStoredFact(read, KEYS);
}
