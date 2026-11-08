// The links of a merge import (review M2; PRD 3.7). Links merge per id by last write wins; then
// an owner keeps no URL twice among its live links: the lexicographically smallest id stays and
// the others end, with a stamp of this device that the import gives (they are listed unstamped).
// A merge never ends links because of the 50-link cap: past it, only the local add is blocked;
// the plan counts the owners left past it, for the preview (Phase 4 review M5).
import type { Link } from '@/shared/db/types';
import { isLive } from '@/shared/sync-meta/sync-meta';
import { countCrowdedOwners, linkOwnerKey } from './export-file-integrity';
import { countPlan, mergeByKey, type CollectionCounts } from './import-merge';

export interface LinkMergePlan {
  /** Links to put as they are. */
  readonly links: readonly Link[];
  /** Live links with the URL of a smaller id at their owner: the import ends them. */
  readonly endedLinks: readonly Link[];
  readonly counts: CollectionCounts;
  /** Owners with more than 50 live links after the merge. */
  readonly crowdedOwners: number;
}

const byId = (a: Link, b: Link) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
const linkId = (link: Link) => link.id;

export function planLinkMerge(local: readonly Link[], incoming: readonly Link[]): LinkMergePlan {
  const merged = mergeByKey(local, incoming, linkId);
  const writesById = new Map(merged.writes.map((link) => [link.id, link]));
  const localIds: ReadonlySet<string> = new Set(local.map(linkId));
  const final = [
    ...local.map((link) => writesById.get(link.id) ?? link),
    ...merged.writes.filter((link) => !localIds.has(link.id)),
  ];
  const sameUrl = Map.groupBy(final.filter(isLive), (link) => `${linkOwnerKey(link)} ${link.url}`);
  const ended = [...sameUrl.values()].flatMap((group) => group.toSorted(byId).slice(1));
  const endedIds: ReadonlySet<string> = new Set(ended.map(linkId));
  const links = merged.writes.filter((link) => !endedIds.has(link.id));
  return {
    links,
    endedLinks: ended,
    crowdedOwners: countCrowdedOwners(final.filter((link) => !endedIds.has(link.id))),
    counts: countPlan(localIds, [...links, ...ended].map(linkId), incoming.map(linkId), 0),
  };
}
