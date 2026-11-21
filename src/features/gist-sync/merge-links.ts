// Links in the Gist merge (FR-17, PRD 3.7, T8.13). Links are records with their own tombstones,
// merged per id by last write wins, so parallel adds on two devices both stay and a title edit
// against a removal is decided by the stamps. Then an owner keeps no URL twice among its live
// links: the lexicographically smallest id stays and the others end (a tombstone 1 ms after
// them, lww.ts). The 50-link cap never ends links here: past it, only a local add is blocked.
import { linkOwnerKey } from '@/features/export-import/export-file-integrity';
import type { Link } from '@/shared/db/types';
import { isLive } from '@/shared/sync-meta/sync-meta';
import { ended } from './lww';
import { compareText } from './sync-data';

/** The links with no URL twice among the live links of one owner. */
export function normalizeLinks(links: readonly Link[]): readonly Link[] {
  const live = links.filter(isLive);
  const sameUrl = Map.groupBy(live, (link) => `${linkOwnerKey(link)} ${link.url}`);
  const losers: ReadonlySet<string> = new Set(
    [...sameUrl.values()].flatMap((group) =>
      group
        .toSorted((a, b) => compareText(a.id, b.id))
        .slice(1)
        .map((link) => link.id),
    ),
  );
  return links.map((link) => (losers.has(link.id) ? ended(link) : link));
}
