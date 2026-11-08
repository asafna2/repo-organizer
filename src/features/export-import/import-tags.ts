// The tags of a merge import (review M1; PRD 3.7). A tag is first one record per id: the newer of
// the local version and the file's version wins (last write wins). Then the tags left with one
// name are resolved by the PRD 3.7 rule: the smallest live id stays, the taggings of the others
// move to it, and the others are removed. They cannot stay as tombstones, since the `&normalized`
// index covers tombstones too; Gist sync must decide the same (P8). Only then are the file's tags
// of ids this device does not have matched by name: a live one joins the tag with its name (and
// brings a deleted one back), a deleted one is dropped, since a deletion only ends its own id.
// Last, a tagging whose tag ended is ended too, as removeTag does. The plan is pure: the records
// that need a stamp of this device (moved, revived and ended ones) are listed for the import,
// which stamps them in its transaction.
import type { RepoTag, Tag } from '@/shared/db/types';
import { isLive } from '@/shared/sync-meta/sync-meta';
import { compareMeta, countPlan, mergeByKey, type CollectionCounts } from './import-merge';

export interface TagMergePlan {
  /** Tags to put as they are. */
  readonly tags: readonly Tag[];
  /** Deleted local tags brought back by a file tag with their name: the import stamps them live. */
  readonly revivedTags: readonly Tag[];
  /** Taggings to put as they are. */
  readonly repoTags: readonly RepoTag[];
  /** Taggings moved to the tag that kept the name: the import stamps them live. */
  readonly movedRepoTags: readonly RepoTag[];
  /** Live taggings of a tag that ended: the import stamps them as tombstones. */
  readonly endedRepoTags: readonly RepoTag[];
  /** Local tags removed because another tag kept their name, and all their taggings. */
  readonly removedTags: readonly string[];
  readonly removedRepoTags: readonly (readonly [number, string])[];
  /** File tag id -> the id its taggings go to; null when the file tag is dropped. */
  readonly idMap: ReadonlyMap<string, string | null>;
  readonly counts: { readonly tags: CollectionCounts; readonly repoTags: CollectionCounts };
}

export interface TagData {
  readonly tags: readonly Tag[];
  readonly repoTags: readonly RepoTag[];
}

export interface TagUnification {
  /** The incoming tags, each under the id of the local tag with its name when there is one. */
  readonly tags: readonly Tag[];
  /** Incoming tag id -> the id it is written under. */
  readonly idMap: ReadonlyMap<string, string>;
}

const byId = (a: Tag, b: Tag) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
const taggingKey = (record: Pick<RepoTag, 'repoId' | 'tagId'>) =>
  `${String(record.repoId)}:${record.tagId}`;
const newer = <T extends Tag | RepoTag>(a: T, b: T): T => (compareMeta(a, b) >= 0 ? a : b);

/** Each local id with its newer version: the local one or the file's. */
function byIdFirst(local: readonly Tag[], incoming: readonly Tag[]): readonly Tag[] {
  const fileById = new Map(incoming.map((tag) => [tag.id, tag]));
  return local.map((tag) => {
    const twin = fileById.get(tag.id);
    return twin !== undefined && compareMeta(twin, tag) > 0 ? twin : tag;
  });
}

interface Resolved {
  readonly kept: readonly Tag[];
  /** Removed id -> the kept id its taggings move to (both live), or null. */
  readonly losers: ReadonlyMap<string, string | null>;
}

/** Tags left with one name: the smallest live id (else the smallest id) stays (PRD 3.7). */
function resolveNames(working: readonly Tag[]): Resolved {
  const groups = [...Map.groupBy(working, (tag) => tag.normalized).values()];
  const decided = groups.map((group) => {
    const live = group.filter(isLive);
    const [keeper = group[0]] = (live.length > 0 ? live : group).toSorted(byId);
    return { keeper, losers: group.filter((tag) => tag !== keeper) };
  });
  const losers = decided.flatMap(({ keeper, losers: lost }) =>
    lost.map((tag) => {
      const moves = keeper !== undefined && isLive(tag) && isLive(keeper);
      return [tag.id, moves ? keeper.id : null] as const;
    }),
  );
  const kept = decided.flatMap(({ keeper }) => (keeper === undefined ? [] : [keeper]));
  return { kept, losers: new Map(losers) };
}

interface Placement {
  readonly id: string | null;
  readonly put: Tag | null;
  readonly revived: Tag | null;
}

/** Where a file tag of an id this device does not have goes: by name, onto the kept tags. */
function place(tag: Tag, holder: Tag | undefined): Placement {
  if (holder === undefined) {
    return { id: tag.id, put: tag, revived: null };
  }
  if (!isLive(tag)) {
    return { id: null, put: null, revived: null };
  }
  const moved = { ...tag, id: holder.id };
  if (isLive(holder)) {
    return { id: holder.id, put: compareMeta(moved, holder) > 0 ? moved : null, revived: null };
  }
  // A deleted local tag with its name comes back; the import stamps it after both versions.
  const revived = { ...moved, updatedAt: newer(tag, holder).updatedAt };
  return { id: holder.id, put: null, revived };
}

interface TagOutcome {
  readonly puts: readonly Tag[];
  readonly revived: readonly Tag[];
  readonly losers: ReadonlyMap<string, string | null>;
  readonly idMap: ReadonlyMap<string, string | null>;
  /** The version of every tag id after the merge. */
  readonly finalById: ReadonlyMap<string, Tag>;
}

function planTags(local: readonly Tag[], incoming: readonly Tag[]): TagOutcome {
  const localIds: ReadonlySet<string> = new Set(local.map((tag) => tag.id));
  const { kept, losers } = resolveNames(byIdFirst(local, incoming));
  const holders = new Map(kept.map((tag) => [tag.normalized, tag]));
  const placed = incoming
    .filter((tag) => !localIds.has(tag.id))
    .map((tag) => ({ from: tag.id, ...place(tag, holders.get(tag.normalized)) }));
  const candidates = [
    ...kept.filter((tag) => !local.includes(tag)),
    ...placed.flatMap(({ put }) => (put === null ? [] : [put])),
  ];
  const puts = [...Map.groupBy(candidates, (tag) => tag.id).values()].map((versions) =>
    versions.reduce((best, tag) => newer(tag, best)),
  );
  const revived = placed.flatMap(({ revived: tag }) => (tag === null ? [] : [tag]));
  const known = incoming.filter((tag) => localIds.has(tag.id));
  const idMap = new Map<string, string | null>([
    ...known.map(
      (tag) => [tag.id, losers.has(tag.id) ? (losers.get(tag.id) ?? null) : tag.id] as const,
    ),
    ...placed.map(({ from, id }) => [from, id] as const),
  ]);
  const finalById = new Map([...kept, ...puts, ...revived].map((tag) => [tag.id, tag]));
  return { puts, revived, losers, idMap, finalById };
}

/** The file's taggings under the ids their tags went to; null keys for dropped ones. */
function remap(incoming: readonly RepoTag[], idMap: ReadonlyMap<string, string | null>) {
  const targets = incoming.map((record) => {
    const tagId = idMap.get(record.tagId) ?? null;
    return tagId === null ? null : tagId === record.tagId ? record : { ...record, tagId };
  });
  return {
    records: targets.flatMap((record) => (record === null ? [] : [record])),
    keys: targets.map((record) => (record === null ? null : taggingKey(record))),
  };
}

/** Live taggings of removed tags, moved to the kept tag unless it is already there. */
function movedTaggings(
  removed: readonly RepoTag[],
  losers: ReadonlyMap<string, string | null>,
  current: (key: string) => RepoTag | undefined,
): readonly RepoTag[] {
  const moved = removed.filter(isLive).flatMap((record) => {
    const tagId = losers.get(record.tagId) ?? null;
    const existing = tagId === null ? undefined : current(taggingKey({ ...record, tagId }));
    if (tagId === null || (existing !== undefined && isLive(existing))) {
      return [];
    }
    const updatedAt = existing === undefined ? record.updatedAt : newer(existing, record).updatedAt;
    return [{ ...record, tagId, updatedAt }];
  });
  return [...Map.groupBy(moved, taggingKey).values()].flatMap((group) => group.slice(0, 1));
}

/** The tags of a merge import, by the rules in the header. */
export function planTagMerge(local: TagData, incoming: TagData): TagMergePlan {
  const outcome = planTags(local.tags, incoming.tags);
  const { losers, finalById } = outcome;
  const kept = local.repoTags.filter((record) => !losers.has(record.tagId));
  const removed = local.repoTags.filter((record) => losers.has(record.tagId));
  const fromFile = remap(incoming.repoTags, outcome.idMap);
  const merged = mergeByKey(kept, fromFile.records, taggingKey);
  const writesByKey = new Map(merged.writes.map((record) => [taggingKey(record), record]));
  const keptByKey = new Map(kept.map((record) => [taggingKey(record), record]));
  const current = (key: string) => writesByKey.get(key) ?? keptByKey.get(key);
  const moved = movedTaggings(removed, losers, current);
  const tagIsLive = (tagId: string) => {
    const tag = finalById.get(tagId);
    return tag !== undefined && isLive(tag);
  };
  const orphans = [...keptByKey.keys(), ...writesByKey.keys()].flatMap((key) => {
    const record = current(key);
    return record !== undefined && isLive(record) && !tagIsLive(record.tagId) ? [record] : [];
  });
  const orphanKeys: ReadonlySet<string> = new Set(orphans.map(taggingKey));
  const localKeys: ReadonlySet<string> = new Set(local.repoTags.map(taggingKey));
  const ended = [...new Map(orphans.map((record) => [taggingKey(record), record])).values()].filter(
    (record) => localKeys.has(taggingKey(record)),
  );
  const writes = merged.writes.filter((record) => !orphanKeys.has(taggingKey(record)));
  return {
    tags: outcome.puts,
    revivedTags: outcome.revived,
    repoTags: writes,
    movedRepoTags: moved,
    endedRepoTags: ended,
    removedTags: [...losers.keys()],
    removedRepoTags: removed.map((record) => [record.repoId, record.tagId] as const),
    idMap: outcome.idMap,
    counts: {
      tags: countPlan(
        new Set(local.tags.map((tag) => tag.id)),
        [...outcome.puts, ...outcome.revived].map((tag) => tag.id),
        incoming.tags.map((tag) => outcome.idMap.get(tag.id) ?? null),
        losers.size,
      ),
      repoTags: countPlan(
        localKeys,
        [...writes, ...moved, ...ended].map(taggingKey),
        fromFile.keys,
        removed.length,
      ),
    },
  };
}

/**
 * The file's tags under the ids they go to by the rules above (id first, then the name for ids
 * this device does not have); dropped ones are left out.
 */
export function unifyTags(local: readonly Tag[], incoming: readonly Tag[]): TagUnification {
  const { idMap } = planTagMerge({ tags: local, repoTags: [] }, { tags: incoming, repoTags: [] });
  const moved = incoming.flatMap((tag) => {
    const id = idMap.get(tag.id) ?? null;
    return id === null ? [] : [{ from: tag.id, tag: id === tag.id ? tag : { ...tag, id } }];
  });
  return {
    tags: moved.map((entry) => entry.tag),
    idMap: new Map(moved.map((entry) => [entry.from, entry.tag.id])),
  };
}
