// T8.08 (PRD 3.7): the cleanup of old tombstones. Not built yet: it keeps every tombstone.
import type { SyncData } from './sync-data';

export const collectTombstones: (data: SyncData, now: number) => SyncData = (data) => data;
