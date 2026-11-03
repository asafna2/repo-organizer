import type { SyncMeta, Tag } from '@/shared/db/types';

export interface MergeCounts {
  readonly added: number;
  readonly updated: number;
  readonly unchanged: number;
}

export interface KeyedMerge<T> extends MergeCounts {
  readonly writes: readonly T[];
}

export interface TagUnification {
  readonly tags: readonly Tag[];
  readonly idMap: ReadonlyMap<string, string>;
}

export function compareMeta(a: SyncMeta, b: SyncMeta): number {
  throw new Error(`not implemented: ${typeof a} ${typeof b}`);
}

export function mergeByKey<T extends SyncMeta>(
  local: readonly T[],
  incoming: readonly T[],
  keyOf: (record: T) => string,
): KeyedMerge<T> {
  throw new Error(`not implemented: ${typeof local} ${typeof incoming} ${typeof keyOf}`);
}

export function unifyTags(local: readonly Tag[], incoming: readonly Tag[]): TagUnification {
  throw new Error(`not implemented: ${typeof local} ${typeof incoming}`);
}
