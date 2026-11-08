// The status of one owner import as the progress and undo controls show it (T7.23, FR-19, PRD
// 3.8): counts per action and outcome, whether the stars run or wait for the shared budget (the
// bucket's next slot, and an estimate of when the last write could start), and whether undo is
// possible now or what blocks it (undo-import.ts).
import type { WriteThrottle } from '@/features/github-api/write-throttle';
import type { ImportBatch, ImportBatchItem } from '@/shared/db/types';
import type { ImportStatusView } from '@/shared/messaging/protocol-owners';
import type { Clock } from '@/shared/time/clock';
import { IMPORT_MAX_WAIT_MS } from './import-runner';
import { undoBlockOf } from './undo-import';

export interface StatusDeps {
  readonly throttle: WriteThrottle;
  readonly clock: Clock;
  /** This device's id. */
  readonly deviceId: string;
  /** Whether the batch's undo is under way on this device. */
  readonly undoing: boolean;
}

function countOf(
  items: readonly ImportBatchItem[],
  action: ImportBatchItem['action'] | null,
  status: ImportBatchItem['status'],
): number {
  return items.filter(
    (item) => (action === null || item.action === action) && item.status === status,
  ).length;
}

function iso(ms: number | null): string | null {
  return ms === null ? null : new Date(ms).toISOString();
}

function stateOf(
  batch: ImportBatch,
  undoing: boolean,
  starPending: number,
  waits: boolean,
): ImportStatusView['state'] {
  if (batch.undoneAt !== null) {
    return 'undone';
  }
  if (undoing) {
    return 'undoing';
  }
  if (starPending === 0) {
    return 'done';
  }
  return waits ? 'waiting' : 'running';
}

export async function importStatusOf(
  deps: StatusDeps,
  batch: ImportBatch,
): Promise<ImportStatusView> {
  const counts = {
    starPending: countOf(batch.items, 'star', 'pending'),
    starDone: countOf(batch.items, 'star', 'done'),
    starFailed: countOf(batch.items, 'star', 'failed'),
    saveDone: countOf(batch.items, 'save', 'done'),
    skipped: countOf(batch.items, null, 'skipped'),
  };
  const writes = batch.undoneAt !== null ? 0 : deps.undoing ? counts.starDone : counts.starPending;
  const next = writes === 0 ? null : await deps.throttle.nextSlotAt();
  const last = writes === 0 ? null : await deps.throttle.estimateDoneAt(writes);
  const waits = next !== null && next - deps.clock.now() > IMPORT_MAX_WAIT_MS;
  const block = undoBlockOf(batch, deps.deviceId, deps.undoing);
  return {
    ...{ batchId: batch.id, ownerLogin: batch.ownerLogin, createdAt: batch.createdAt },
    state: stateOf(batch, deps.undoing, counts.starPending, waits),
    counts,
    createdFolders: batch.createdFolderIds.length,
    nextWriteAt: iso(next),
    estimatedDoneAt: iso(last),
    canUndo: block === null && !deps.undoing,
    undoBlockedBy: block,
    undoneAt: batch.undoneAt,
  };
}
