// T8.04 (PRD 3.7): the merge of two sync states. Not built yet.
import type { TreeRepair } from '@/features/folders/folder-tree';
import type { SyncCollection, SyncData } from './sync-data';

export type KeysByCollection = Readonly<Record<SyncCollection, readonly string[]>>;

export interface MergeOptions {
  /** Drops the tombstones the cleanup allows at this time (tombstone-gc.ts); none without it. */
  readonly collectAt?: number;
}

export interface MergeResult {
  readonly data: SyncData;
  readonly derived: KeysByCollection;
  readonly removed: KeysByCollection;
  readonly repairs: readonly TreeRepair[];
}

export const mergeSyncData: (
  a: SyncData,
  b: SyncData,
  options?: MergeOptions,
) => MergeResult = () => {
  throw new Error('Not built yet.');
};
