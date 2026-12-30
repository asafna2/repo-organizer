// D66: what GitHub says of repositories by `owner/name`, for the tag file. The export asks right
// before it writes the file, so only a repository GitHub still calls public goes in; the import
// asks before it saves anything, so only a repository that exists comes in. One alias query
// (`lookupReposByFullName`) takes up to 100 names; the names go in order, one request after the
// other, and one failed request fails the whole check, so a repository is never taken for public
// on a partial answer. A name that is not `owner/name`, or an answer GitHub sent with broken
// fields, counts as missing: the export leaves it out, the import skips it.
import type { GraphQLClient } from '@/features/github-api/graphql-client';
import type { GitHubApiError } from '@/features/github-api/errors';
import {
  lookupReposByFullName,
  MAX_REPOS_PER_REQUEST,
  type RepoLookupBatch,
} from '@/features/github-api/repo-nodes-api';
import type { GitHubRepoFields } from '@/shared/db/types';
import { err, ok, type Result } from '@/shared/result';
import { isRepoName } from './tag-file-schema';

export type RepoCheck =
  { readonly kind: 'found'; readonly repo: GitHubRepoFields } | { readonly kind: 'missing' };

/** What GitHub said, by `owner/name` in lower case. */
export type RepoChecks = ReadonlyMap<string, RepoCheck>;

export type CheckFailure =
  { readonly kind: 'no-token' } | { readonly kind: 'github'; readonly error: GitHubApiError };

export type NameLookup = (
  names: readonly string[],
) => Promise<Result<RepoLookupBatch, GitHubApiError>>;

const MISSING: RepoCheck = { kind: 'missing' };

/** The names to ask about: each once, in lower case, and only those that are owner/name. */
function askable(names: readonly string[]): readonly string[] {
  return [...new Set(names.map((name) => name.toLowerCase()))].filter(isRepoName);
}

function batchesOf(names: readonly string[]): readonly (readonly string[])[] {
  const count = Math.ceil(names.length / MAX_REPOS_PER_REQUEST);
  return Array.from({ length: count }, (_, index) =>
    names.slice(index * MAX_REPOS_PER_REQUEST, (index + 1) * MAX_REPOS_PER_REQUEST),
  );
}

/** What `lookup` says of each name; a name it was not asked about is missing. */
export async function checkNames(
  lookup: NameLookup,
  names: readonly string[],
): Promise<Result<RepoChecks, GitHubApiError>> {
  let answered: readonly (readonly [string, RepoCheck])[] = [];
  for (const batch of batchesOf(askable(names))) {
    const answer = await lookup(batch);
    if (!answer.success) {
      return answer;
    }
    const checks = batch.map((name, index) => {
      const item = answer.data.items[index];
      const check: RepoCheck =
        item?.kind === 'found' ? { kind: 'found', repo: item.repo } : MISSING;
      return [name, check] as const;
    });
    answered = [...answered, ...checks];
  }
  const known = new Map(answered);
  const all = names.map((name) => name.toLowerCase());
  return ok(new Map(all.map((name) => [name, known.get(name) ?? MISSING])));
}

/** What GitHub says of each name, with the stored token. */
export async function checkRepos(
  graphql: () => Promise<GraphQLClient | null>,
  names: readonly string[],
): Promise<Result<RepoChecks, CheckFailure>> {
  const client = await graphql();
  if (client === null) {
    return err({ kind: 'no-token' });
  }
  const checked = await checkNames((batch) => lookupReposByFullName(client, batch), names);
  return checked.success ? checked : err({ kind: 'github', error: checked.error });
}
