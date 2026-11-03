// T3.26 (and T3.25 for a gone repository): save a repository in the extension by `owner/name`.
// A repository already in the library (active and starred, owned or saved) is reported, not
// added again, and GitHub is not asked. Otherwise one alias query (`repository(owner:, name:)`)
// looks it up: a missing one is an error and nothing is saved; a found one is saved first (a
// saved repository without a row is valid, PRD 3.7), then its row is written with the metadata
// GitHub sent, active, so it shows at once and a gone repository comes back.
import { createRepoStore } from '@/features/corpus/repo-store';
import type { UserStores } from '@/features/dashboard-ui/user-stores';
import type { GraphQLClient } from '@/features/github-api/graphql-client';
import { lookupReposByFullName } from '@/features/github-api/repo-nodes-api';
import type { RepoOrganizerDb } from '@/shared/db/db';
import type { GitHubRepoFields, Repo } from '@/shared/db/types';
import { err, ok, type Result } from '@/shared/result';
import { isLive } from '@/shared/sync-meta/sync-meta';
import { NO_TOKEN, githubFailure, type ActionFailure } from './star-repo';

export type SaveByNameOutcome =
  | { readonly kind: 'saved'; readonly repoId: number; readonly fullName: string }
  | { readonly kind: 'exists'; readonly repoId: number; readonly fullName: string };

export interface SaveByNameDeps {
  readonly stores: UserStores;
  readonly graphql: () => Promise<GraphQLClient | null>;
}

const NO_SOURCES = { starred: false, owned: false } as const;
const NOT_SEEN = { starredRunId: null, ownedRunId: null } as const;

/** The row of a repository already in the library, or null. */
async function inLibrary(db: RepoOrganizerDb, row: Repo | undefined): Promise<Repo | null> {
  if (row === undefined || row.status !== 'active') {
    return null;
  }
  if (row.sources.starred || row.sources.owned) {
    return row;
  }
  const saved = await db.savedRepos.get(row.id);
  return saved !== undefined && isLive(saved) ? row : null;
}

function existing(row: Repo): Result<SaveByNameOutcome, ActionFailure> {
  return ok({ kind: 'exists', repoId: row.id, fullName: row.fullName });
}

async function writeRow(db: RepoOrganizerDb, fields: GitHubRepoFields): Promise<void> {
  try {
    const previous = await db.repos.get(fields.id);
    await createRepoStore(db).putMany([
      {
        ...fields,
        starredAt: previous?.starredAt ?? null,
        sources: previous?.sources ?? NO_SOURCES,
        seen: previous?.seen ?? NOT_SEEN,
        status: 'active',
        goneAt: null,
      },
    ]);
  } catch {
    // The save stands without a row: the next refresh brings the metadata (PRD 3.7).
  }
}

export async function saveRepoByName(
  deps: SaveByNameDeps,
  fullName: string,
): Promise<Result<SaveByNameOutcome, ActionFailure>> {
  const { db } = deps.stores;
  const known = await inLibrary(
    db,
    await db.repos.where('fullName').equalsIgnoreCase(fullName).first(),
  );
  if (known !== null) {
    return existing(known);
  }
  const client = await deps.graphql();
  if (client === null) {
    return err(NO_TOKEN);
  }
  const answer = await lookupReposByFullName(client, [fullName]);
  if (!answer.success) {
    return err(githubFailure(answer.error, 'errors.github.http'));
  }
  const [lookup] = answer.data.items;
  if (lookup?.kind !== 'found') {
    return err({ messageKey: 'errors.saved.notFound', params: { name: fullName } });
  }
  const { repo } = lookup;
  const renamed = await inLibrary(db, await db.repos.get(repo.id));
  if (renamed !== null) {
    return existing(renamed);
  }
  const saved = await deps.stores.saved.save({
    repoId: repo.id,
    nodeId: repo.nodeId,
    fullName: repo.fullName,
  });
  if (!saved.success) {
    return err({ messageKey: saved.error.messageKey });
  }
  await writeRow(db, repo);
  return ok({ kind: 'saved', repoId: repo.id, fullName: repo.fullName });
}
