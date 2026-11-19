// Tags in the Gist merge (PRD 3.7, FR-03): when one name (`normalized`) is held by several tags,
// for example the same tag made on two devices, the smallest live id stays (else the smallest id)
// and every other live tag of that name ends: its live taggings move to the tag that stayed and
// end on it. Deleted tags of that name stay tombstones. The ended tag stays in the sync data, so
// an older live copy on a third device can never bring it back (last write wins keeps the
// tombstone); a device stores only one tag of a name, since the `&normalized` index covers
// tombstones too (local-apply.ts leaves the others out). A tagging whose tag is missing is
// removed (a file must never hold one, export-file-integrity.ts), and a live tagging of a deleted
// tag ends, as removeTag does. No rule needs a clock: an ended record is a tombstone 1 ms after
// it (lww.ts).
import type { RepoTag, Tag } from '@/shared/db/types';
import { isLive } from '@/shared/sync-meta/sync-meta';
import { ended, newerRecord } from './lww';
import { compareText } from './sync-data';

export interface TagSets {
  readonly tags: readonly Tag[];
  readonly repoTags: readonly RepoTag[];
}

const taggingKey = (record: RepoTag) => `${String(record.repoId)}:${record.tagId}`;

/** The tag that keeps each name: the smallest live id, else the smallest id. */
export function nameKeeper(group: readonly Tag[]): Tag | undefined {
  const live = group.filter(isLive);
  return (live.length > 0 ? live : group).toSorted((a, b) => compareText(a.id, b.id))[0];
}

/** Every tag, the live ones that lost their name ended, and where their taggings go. */
function resolveNames(tags: readonly Tag[]) {
  const decided = [...Map.groupBy(tags, (tag) => tag.normalized).values()].map((group) => ({
    keeper: nameKeeper(group),
    group,
  }));
  const moves = new Map(
    decided.flatMap(({ keeper, group }) =>
      keeper === undefined
        ? []
        : group
            .filter((tag) => tag !== keeper && isLive(tag))
            .map((tag) => [tag.id, keeper.id] as const),
    ),
  );
  const resolved = tags.map((tag) => (moves.has(tag.id) ? ended(tag) : tag));
  return { tags: resolved, moves };
}

/** One live tag per name, the taggings of ended tags on the tag that kept the name. */
export function normalizeTags(sets: TagSets): TagSets {
  const { tags, moves } = resolveNames(sets.tags);
  const byId = new Map(tags.map((tag) => [tag.id, tag]));
  const placed = sets.repoTags.flatMap((record) => {
    if (!byId.has(record.tagId)) {
      return [];
    }
    const target = moves.get(record.tagId);
    return target === undefined || !isLive(record)
      ? [record]
      : [ended(record), { ...record, tagId: target }];
  });
  const merged = [...Map.groupBy(placed, taggingKey).values()].map((versions) =>
    versions.reduce(newerRecord),
  );
  const repoTags = merged.map((record) => {
    const tag = byId.get(record.tagId);
    return isLive(record) && tag !== undefined && !isLive(tag) ? ended(record) : record;
  });
  return { tags, repoTags };
}
