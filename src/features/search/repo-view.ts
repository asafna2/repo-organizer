// RepoView (PRD 3.3): a repository joined in memory with what the user added to it. It is built
// here, never stored, and search, filters and sort are pure functions over it. Phase 2 has no
// user data yet; Phase 3 adds the tags, the note, the links and the saved state (FR-17, FR-19),
// and their text joins `searchText`.
import type {
  IsoDateTime,
  Link,
  Note,
  Repo,
  RepoSources,
  RepoTag,
  SavedRepo,
  Tag,
} from '@/shared/db/types';
import { normalizeSearchText } from './search';

export interface RepoViewSources extends RepoSources {
  readonly saved: boolean;
}

export interface RepoView extends Repo {
  readonly sources: RepoViewSources;
  /** The repository part of `fullName` (`owner/name`). */
  readonly name: string;
  /** `name` in lower case, compared by the name sort (GitHub names are ASCII). */
  readonly nameKey: string;
  /** What text search matches: the full name, the description and the topics, normalized. */
  readonly searchText: string;
  readonly savedAt: IsoDateTime | null;
  readonly tags: readonly Tag[];
  readonly tagIds: readonly string[];
  readonly note: string | null;
  readonly linkCount: number;
}

export interface LinkText {
  readonly title: string;
  readonly host: string;
}

export interface RepoUserData {
  readonly tagsByRepo: ReadonlyMap<number, readonly Tag[]>;
  readonly noteByRepo: ReadonlyMap<number, string>;
  readonly linksByRepo: ReadonlyMap<number, readonly LinkText[]>;
  readonly savedAtByRepo: ReadonlyMap<number, IsoDateTime>;
}

export interface UserDataRecords {
  readonly tags?: readonly Tag[];
  readonly repoTags?: readonly RepoTag[];
  readonly notes?: readonly Note[];
  readonly links?: readonly Link[];
  readonly savedRepos?: readonly SavedRepo[];
}

export const EMPTY_USER_DATA: RepoUserData = {
  tagsByRepo: new Map(),
  noteByRepo: new Map(),
  linksByRepo: new Map(),
  savedAtByRepo: new Map(),
};

export function indexUserData(records: UserDataRecords): RepoUserData {
  throw new Error(`not implemented: ${typeof records}`);
}

// Query tokens never contain whitespace, so a line break keeps a token from matching across
// two fields.
const FIELD_SEPARATOR = '\n';

function repoName(fullName: string): string {
  const slash = fullName.indexOf('/');
  return slash === -1 ? fullName : fullName.slice(slash + 1);
}

export function toRepoView(repo: Repo, data: RepoUserData = EMPTY_USER_DATA): RepoView {
  const name = repoName(repo.fullName);
  const fields = [repo.fullName, repo.description ?? '', ...repo.topics];
  return {
    ...repo,
    sources: { ...repo.sources, saved: data.savedAtByRepo.size < 0 },
    name,
    nameKey: name.toLowerCase(),
    searchText: normalizeSearchText(fields.join(FIELD_SEPARATOR)),
    savedAt: null,
    tags: [],
    tagIds: [],
    note: null,
    linkCount: 0,
  };
}

/** One view per repository, in the same order. Build them again when the repositories change. */
export function buildRepoViews(
  repos: readonly Repo[],
  data: RepoUserData = EMPTY_USER_DATA,
): readonly RepoView[] {
  return repos.map((repo) => toRepoView(repo, data));
}
