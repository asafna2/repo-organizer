// Round 3, D56 (the user's item 16; it reverses L-3 on the user's request): the "N of M" of the bar
// on another user's or organization's page. N is how many public repositories of the owner are in
// the library: an active row that is starred or owned, or saved in the extension, and a save with
// no row yet (gone and private rows left out, so N compares with GitHub's public count). M is the
// owner's `public_repos` from GET /users/{login}, through the owner cache of owner-handlers.ts
// (an hour per owner, security review M3); null without a token or when GitHub fails.
import type { GitHubClient } from '@/features/github-api/http-client';
import { fetchOwner, type OwnerTypeCache } from '@/features/github-api/owner-repos-api';
import type { RepoOrganizerDb } from '@/shared/db/db';
import type { Repo } from '@/shared/db/types';
import { logger } from '@/shared/logger';
import { isLive } from '@/shared/sync-meta/sync-meta';

function counts(row: Repo, saved: ReadonlySet<number>): boolean {
  const kept = row.sources.starred || row.sources.owned || saved.has(row.id);
  return row.status === 'active' && !row.isPrivate && kept;
}

/** N: the owner's public repositories in the library. */
export function countOwnerLibrary(db: RepoOrganizerDb, login: string): Promise<number> {
  const prefix = `${login.toLowerCase()}/`;
  return db.transaction('r', db.repos, db.savedRepos, async () => {
    const rows = await db.repos.where('fullName').startsWithIgnoreCase(prefix).toArray();
    const saves = (await db.savedRepos.filter(isLive).toArray()).filter((save) =>
      save.fullName.toLowerCase().startsWith(prefix),
    );
    const saved: ReadonlySet<number> = new Set(saves.map((save) => save.repoId));
    const known: ReadonlySet<number> = new Set(rows.map((row) => row.id));
    const savedOnly = saves.filter((save) => !known.has(save.repoId));
    return rows.filter((row) => counts(row, saved)).length + savedOnly.length;
  });
}

/** M: the owner's public repository count, or null. */
export async function publicRepoCount(
  client: GitHubClient | null,
  login: string,
  cache: OwnerTypeCache,
): Promise<number | null> {
  if (client === null) {
    return null;
  }
  const owner = await fetchOwner(client, login, cache);
  if (!owner.success) {
    logger.warn('The public repository count of an owner could not be read.', {
      code: owner.error.code,
    });
    return null;
  }
  return owner.data.publicRepos ?? null;
}
