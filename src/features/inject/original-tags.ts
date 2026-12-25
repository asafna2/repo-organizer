// D63 (the user's request of 2026-12-25): on github.com, as in the dashboard (fork-links.ts), an
// own fork shows its original's live tags after its own while the setting `forkTags` is on. The
// original is the repository whose full name in lower case is the `parentKey` of the fork's
// status row, among the stored rows the library has (rule A of the review of 2026-12-25: active,
// and starred, owned or saved in the extension; then the lower id), never the fork itself. One
// level only: the original's own tags, never what it would inherit. Tags the fork has itself are
// left out, and so is an original whose name the answers could not carry. Read in one batch for
// every fork asked: the statuses, the originals and their saves, then their tags.
import { isOwnFork, reposByName } from '@/features/search/fork-links';
import type { RepoOrganizerDb } from '@/shared/db/db';
import type { Repo } from '@/shared/db/types';
import { fullNameSchema } from '@/shared/db/user-schema';
import type { InheritedTags, TagChip } from '@/shared/messaging/protocol-inject';
import { isLive } from '@/shared/sync-meta/sync-meta';
import { tagsByRepo } from './tag-chips';

/** A repository asked for: its id and its stored row (null for one only saved). */
export interface AskedRepo {
  readonly repoId: number;
  readonly row: Repo | null;
}

interface ForkPair {
  readonly forkId: number;
  readonly original: Repo;
}

/** The original of each own fork among `asked` that has one. */
async function originalsOf(
  db: RepoOrganizerDb,
  asked: readonly AskedRepo[],
): Promise<readonly ForkPair[]> {
  const forks = asked.filter((entry) => entry.row !== null && isOwnFork(entry.row));
  if (forks.length === 0) {
    return [];
  }
  const statuses = await db.forkStatus.bulkGet(forks.map((fork) => fork.repoId));
  const keyOf = (index: number) => statuses[index]?.parentKey ?? null;
  const keys = forks.flatMap((_, index) => keyOf(index) ?? []);
  if (keys.length === 0) {
    return [];
  }
  const rows = await db.repos.where('fullName').anyOfIgnoreCase(keys).toArray();
  const saves = await db.savedRepos.bulkGet(rows.map((row) => row.id));
  const saved = new Set(
    saves.flatMap((row) => (row !== undefined && isLive(row) ? [row.repoId] : [])),
  );
  const byName = reposByName(rows, new Set(keys), saved);
  return forks.flatMap((fork, index) => {
    const key = keyOf(index);
    const original = key === null ? undefined : byName.get(key);
    return original === undefined ||
      original.id === fork.repoId ||
      !fullNameSchema.safeParse(original.fullName).success
      ? []
      : [{ forkId: fork.repoId, original }];
  });
}

/**
 * The original's tags of each own fork among `asked`, without the tags it has itself (`own`, by
 * repository); a fork without any has no entry.
 */
export async function inheritedTagsOf(
  db: RepoOrganizerDb,
  asked: readonly AskedRepo[],
  own: ReadonlyMap<number, readonly TagChip[]>,
): Promise<ReadonlyMap<number, InheritedTags>> {
  const pairs = await originalsOf(db, asked);
  if (pairs.length === 0) {
    return new Map();
  }
  const tags = await tagsByRepo(db, [...new Set(pairs.map((pair) => pair.original.id))]);
  return new Map(
    pairs.flatMap(({ forkId, original }) => {
      const mine = new Set((own.get(forkId) ?? []).map((tag) => tag.id));
      const shown = (tags.get(original.id) ?? []).filter((tag) => !mine.has(tag.id));
      return shown.length === 0
        ? []
        : [[forkId, { from: original.fullName, tags: shown }] as const];
    }),
  );
}
