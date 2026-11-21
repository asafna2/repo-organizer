// Import batches from the gist (FR-19, PRD 3.7; fix round decision 2, security review H1). Pending
// star writes of a batch run on its origin device with the user's token, so a batch is work this
// device's own owner import made, never work the gist hands it: anyone who can write the gist
// could otherwise make this device star repositories or, through undo, unstar them and delete
// folders. So a batch from the gist:
// - that names this device as its origin while this device has no such batch is never stored;
// - for a batch this device made, may only move an existing item out of `pending` (to done,
//   failed or skipped) and end the batch; its owner, origin, items, folders and undo stay local;
// - may never turn a batch of another device into one of this device.
// Undo then acts only on batches made here (undo-import.ts checks the origin).
import type { ImportBatch, ImportBatchItem } from '@/shared/db/types';

function settledItems(
  local: readonly ImportBatchItem[],
  remote: readonly ImportBatchItem[],
): readonly ImportBatchItem[] {
  const byRepo = new Map(remote.map((item) => [item.repoId, item]));
  return local.map((item) => {
    const status = byRepo.get(item.repoId)?.status;
    return item.status === 'pending' && status !== undefined && status !== 'pending'
      ? { ...item, status }
      : item;
  });
}

/** The version of a batch from the gist that this device may store, or null for none. */
export function guardBatch(
  remote: ImportBatch,
  local: ImportBatch | undefined,
  deviceId: string,
): ImportBatch | null {
  if (local === undefined) {
    return remote.originDeviceId === deviceId ? null : remote;
  }
  if (local.originDeviceId !== deviceId) {
    return { ...remote, originDeviceId: local.originDeviceId };
  }
  return {
    ...remote,
    originDeviceId: local.originDeviceId,
    ownerLogin: local.ownerLogin,
    createdAt: local.createdAt,
    createdFolderIds: local.createdFolderIds,
    undoneAt: local.undoneAt,
    items: settledItems(local.items, remote.items),
  };
}
