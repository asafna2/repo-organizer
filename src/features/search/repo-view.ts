// RepoView (PRD 3.3): a repository joined in memory with what the user added to it. It is built
// here, never stored, and search, filters and sort are pure functions over it. Phase 2 has no
// user data yet; Phase 3 adds the tags, the note, the links and the saved state (FR-17, FR-19),
// and their text joins `searchText`.
import type { Repo } from '@/shared/db/types';
import { normalizeSearchText } from './search';

export interface RepoView extends Repo {
  /** The repository part of `fullName` (`owner/name`). */
  readonly name: string;
  /** `name` in lower case, compared by the name sort (GitHub names are ASCII). */
  readonly nameKey: string;
  /** What text search matches: the full name, the description and the topics, normalized. */
  readonly searchText: string;
}

// Query tokens never contain whitespace, so a line break keeps a token from matching across
// two fields.
const FIELD_SEPARATOR = '\n';

function repoName(fullName: string): string {
  const slash = fullName.indexOf('/');
  return slash === -1 ? fullName : fullName.slice(slash + 1);
}

export function toRepoView(repo: Repo): RepoView {
  const name = repoName(repo.fullName);
  const fields = [repo.fullName, repo.description ?? '', ...repo.topics];
  return {
    ...repo,
    name,
    nameKey: name.toLowerCase(),
    searchText: normalizeSearchText(fields.join(FIELD_SEPARATOR)),
  };
}

/** One view per repository, in the same order. Build them again when the repositories change. */
export function buildRepoViews(repos: readonly Repo[]): readonly RepoView[] {
  return repos.map((repo) => toRepoView(repo));
}
