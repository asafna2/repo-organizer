// Whether the first sync has brought the library in, from the sync state the dashboard follows.
import type { SyncStatusState } from '@/features/corpus/use-sync-status';

type SyncFacts = Pick<SyncStatusState, 'progress' | 'status'>;

/** No sync runs now, and at least one source has finished once. */
export function syncDone({ progress, status }: SyncFacts): boolean {
  const running = progress?.phase === 'running' || status?.running === true;
  const succeeded = [status?.starred, status?.owned].some((source) => source?.lastSuccessAt);
  return !running && succeeded;
}

/**
 * The first sync is behind the user: both sources finished once (a later sync may be running), or
 * none runs and one of them did. One source done while the other is read is still the first sync.
 */
export function firstSyncDone(state: SyncFacts): boolean {
  const { status } = state;
  const both = Boolean(status?.starred.lastSuccessAt) && Boolean(status?.owned.lastSuccessAt);
  return both || syncDone(state);
}
