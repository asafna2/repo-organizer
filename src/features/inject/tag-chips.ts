// The live tags of repositories as the injected UI draws them (T7.06): id, name and color, in
// the order of their normalized names, at most TAGS_PER_REPO_MAX per repository, read in one
// batch. The badges, the panel's details, the closed head and (D63) an own fork's tags from its
// original share it.
import type { RepoOrganizerDb } from '@/shared/db/db';
import type { Tag } from '@/shared/db/types';
import { TAGS_PER_REPO_MAX, type TagChip } from '@/shared/messaging/protocol-inject';
import { isLive } from '@/shared/sync-meta/sync-meta';

function chipOf(tag: Tag): TagChip {
  return { id: tag.id, name: tag.name, color: tag.color };
}

/** The live tags of each repository of `ids`, by normalized name, at most TAGS_PER_REPO_MAX. */
export async function tagsByRepo(
  db: RepoOrganizerDb,
  ids: readonly number[],
): Promise<ReadonlyMap<number, readonly TagChip[]>> {
  const links = await db.repoTags
    .where('repoId')
    .anyOf([...ids])
    .filter(isLive)
    .toArray();
  const tagIds = [...new Set(links.map((link) => link.tagId))];
  const tags = (await db.tags.bulkGet(tagIds)).filter(
    (tag): tag is Tag => tag !== undefined && isLive(tag),
  );
  const byId = new Map(tags.map((tag) => [tag.id, tag]));
  return new Map(
    ids.map((id) => {
      const own = links.flatMap((link) => {
        const tag = link.repoId === id ? byId.get(link.tagId) : undefined;
        return tag === undefined ? [] : [tag];
      });
      const sorted = own.toSorted((a, b) => a.normalized.localeCompare(b.normalized));
      return [id, sorted.slice(0, TAGS_PER_REPO_MAX).map(chipOf)];
    }),
  );
}
