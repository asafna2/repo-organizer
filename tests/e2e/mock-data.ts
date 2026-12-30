// Synthetic GitHub data for the E2E mock server: deterministic, so a spec can compute what the
// dashboard should show. Owners are example-org (starred) and example-user (owned) only.

export interface MockDataset {
  readonly starred: number;
  readonly owned: number;
  /** The first `privateOwned` owned repos are private. */
  readonly privateOwned?: number;
  /** `/user` sends the classic `public_repo` scope, so the token may star (T3.25). */
  readonly starWrite?: boolean;
  /** T7.25: public repositories of the organization TEAM_OWNER (forks and archived among them). */
  readonly team?: number;
  /**
   * D62: `/user` sends the token's expiry in GitHub's format ("2026-12-31 12:00:00 UTC"). Like
   * GitHub, the mock does not list the header in Access-Control-Expose-Headers.
   */
  readonly tokenExpiresAt?: string;
  /**
   * D63: the upstream of every owned fork (example-org/<the fork's name>) is starred too, as the
   * newest stars, so each own fork has its original in the library.
   */
  readonly forkUpstreams?: boolean;
  /**
   * The README screenshots (tests/screenshots): repositories that look real, served in place of
   * the synthetic ones. `owned` is then the length of `demo.owned`.
   */
  readonly demo?: DemoRepos;
}

/** A repository in the REST shape the mock serves. */
export type RepoJson = ReturnType<typeof repoJson>;

/** A starred item in the star+json shape. */
export interface StarredJson {
  readonly starred_at: string;
  readonly repo: RepoJson;
}

/** Repositories for the screenshots, served as they are (MockDataset.demo). */
export interface DemoRepos {
  readonly starred: readonly StarredJson[];
  readonly owned: readonly RepoJson[];
}

/** T7.25: an organization the user neither stars nor owns, for the owner-page import. */
export const TEAM_OWNER = 'example-team';

export const WORDS = [
  'atlas',
  'beacon',
  'compass',
  'harbor',
  'lantern',
  'meadow',
  'orbit',
  'quarry',
  'summit',
  'tundra',
] as const;

export const LANGUAGES = ['TypeScript', 'Go', 'Python', 'Rust', null] as const;

const NEWEST = Date.parse('2026-11-01T00:00:00Z');
const MINUTE = 60_000;

function iso(time: number): string {
  return new Date(time).toISOString();
}

export function repoJson(fields: {
  readonly id: number;
  readonly owner: string;
  readonly name: string;
  readonly description: string;
  readonly language: string | null;
  readonly fork: boolean;
  readonly archived: boolean;
  readonly isPrivate: boolean;
  readonly stars: number;
  readonly pushed: number;
  /** GitHub's topics; a synthetic repository has one, "synthetic". */
  readonly topics?: readonly string[];
  /** When it was created; synthetic repositories share one date. */
  readonly created?: string;
}) {
  return {
    id: fields.id,
    node_id: `R_e2e_${String(fields.id)}`,
    name: fields.name,
    full_name: `${fields.owner}/${fields.name}`,
    private: fields.isPrivate,
    visibility: fields.isPrivate ? 'private' : 'public',
    owner: { login: fields.owner, id: fields.owner === 'example-user' ? 501 : 502 },
    html_url: `https://github.com/${fields.owner}/${fields.name}`,
    description: fields.description,
    fork: fields.fork,
    archived: fields.archived,
    created_at: fields.created ?? '2025-01-15T08:00:00Z',
    pushed_at: iso(fields.pushed),
    stargazers_count: fields.stars,
    language: fields.language,
    topics: [...(fields.topics ?? ['synthetic'])],
  };
}

/** Starred item `index` (newest first, one minute apart), in the star+json shape. */
export function starredItemJson(index: number) {
  const word = WORDS[index % WORDS.length] ?? 'atlas';
  return {
    starred_at: iso(NEWEST - index * MINUTE),
    repo: repoJson({
      id: 100_000 + index,
      owner: 'example-org',
      name: `${word}-${String(index).padStart(5, '0')}`,
      description: `Synthetic ${word} tool number ${String(index)}`,
      language: LANGUAGES[index % LANGUAGES.length] ?? null,
      fork: index % 7 === 3,
      archived: index % 11 === 5,
      isPrivate: false,
      stars: (index * 37) % 5000,
      pushed: NEWEST - index * 3 * MINUTE,
    }),
  };
}

/** Owned repo `index` of `dataset`: the first `privateOwned` are private, every fourth a fork. */
export function ownedRepoJson(index: number, dataset: MockDataset): RepoJson {
  const demo = dataset.demo?.owned[index];
  if (demo !== undefined) {
    return demo;
  }
  return repoJson({
    id: 200_000 + index,
    owner: 'example-user',
    name: `toolkit-${String(index).padStart(3, '0')}`,
    description: `Your synthetic toolkit ${String(index)}`,
    language: index % 2 === 0 ? 'Go' : 'TypeScript',
    fork: index % 4 === 1,
    archived: false,
    isPrivate: index < (dataset.privateOwned ?? 0),
    stars: index,
    pushed: NEWEST - index * 60 * MINUTE,
  });
}

/** D63: the starred upstream of owned fork `index` (example-org/<its name>), newer than the rest. */
export function upstreamItemJson(index: number, dataset: MockDataset) {
  const fork = ownedRepoJson(index, dataset);
  return {
    starred_at: iso(NEWEST + (index + 1) * MINUTE),
    repo: repoJson({
      id: 500_000 + index,
      owner: 'example-org',
      name: fork.name,
      description: `The upstream of your toolkit ${String(index)}`,
      language: fork.language,
      fork: false,
      archived: false,
      isPrivate: false,
      stars: 1000 + index,
      pushed: NEWEST - index * MINUTE,
    }),
  };
}

/** The starred items of `dataset`, newest first: D63 the upstreams of its forks, then the rest. */
export function starredItems(dataset: MockDataset): readonly StarredJson[] {
  if (dataset.demo !== undefined) {
    return dataset.demo.starred;
  }
  const forks = Array.from({ length: dataset.owned }, (_, index) => index).filter(
    (index) => dataset.forkUpstreams === true && ownedRepoJson(index, dataset).fork,
  );
  return [
    ...forks.toReversed().map((index) => upstreamItemJson(index, dataset)),
    ...Array.from({ length: dataset.starred }, (_, index) => starredItemJson(index)),
  ];
}

/** T7.25: public repo `index` of TEAM_OWNER; every fifth from 3 is a fork, from 4 archived. */
export function teamRepoJson(index: number) {
  const word = WORDS[index % WORDS.length] ?? 'atlas';
  return repoJson({
    id: 400_000 + index,
    owner: TEAM_OWNER,
    name: `${word}-kit-${String(index).padStart(2, '0')}`,
    description: `Team ${word} board ${String(index)}`,
    language: 'Python',
    fork: index % 5 === 3,
    archived: index % 5 === 4,
    isPrivate: false,
    stars: index,
    pushed: NEWEST - index * 60 * MINUTE,
  });
}

export function rateLimitJson() {
  const core = { limit: 5000, remaining: 4990, reset: 1_900_000_000, used: 10, resource: 'core' };
  return { resources: { core }, rate: core };
}

/** Repositories GraphQL knows but no list returns: what the user saves by name (T3.26). */
export const SAVABLE_REPOS = ['example-org/beacon-kept', 'example-org/harbor-kept'] as const;

/** The GraphQL node of a savable repository (PRD 3.3 fields), or null for any other name. */
export function savableNodeJson(fullName: string) {
  const index = SAVABLE_REPOS.findIndex((name) => name.toLowerCase() === fullName.toLowerCase());
  const name = SAVABLE_REPOS[index];
  if (name === undefined) {
    return null;
  }
  return {
    __typename: 'Repository',
    id: `R_e2e_kept_${String(index)}`,
    databaseId: 300_000 + index,
    nameWithOwner: name,
    owner: { login: 'example-org' },
    url: `https://github.com/${name}`,
    description: `Saved synthetic repository ${String(index)}`,
    repositoryTopics: { nodes: [{ topic: { name: 'synthetic' } }] },
    primaryLanguage: { name: 'Go' },
    stargazerCount: 5,
    isFork: false,
    isArchived: false,
    isPrivate: false,
    createdAt: '2025-01-15T08:00:00Z',
    pushedAt: iso(NEWEST),
  };
}

/** A repository in GitHub's GraphQL shape (PRD 3.3 fields), from its REST shape. */
function graphNodeOf(repo: RepoJson) {
  return {
    __typename: 'Repository',
    id: repo.node_id,
    databaseId: repo.id,
    nameWithOwner: repo.full_name,
    owner: { login: repo.owner.login },
    url: repo.html_url,
    description: repo.description,
    repositoryTopics: { nodes: repo.topics.map((name) => ({ topic: { name } })) },
    primaryLanguage: repo.language === null ? null : { name: repo.language },
    stargazerCount: repo.stargazers_count,
    isFork: repo.fork,
    isArchived: repo.archived,
    isPrivate: repo.private,
    createdAt: repo.created_at,
    pushedAt: repo.pushed_at,
  };
}

/**
 * D66: the GraphQL node of a repository the dataset stars or owns, private ones included (GitHub
 * answers a token about its own private repositories), or null. A tag's export asks for each.
 */
export function datasetNodeJson(dataset: MockDataset, fullName: string) {
  const key = fullName.toLowerCase();
  const owned = Array.from({ length: dataset.owned }, (_, index) => ownedRepoJson(index, dataset));
  const repos = [...starredItems(dataset).map((item) => item.repo), ...owned];
  const repo = repos.find((candidate) => candidate.full_name.toLowerCase() === key);
  return repo === undefined ? null : graphNodeOf(repo);
}
