import type { RepoGraph } from '../msw/handlers/github-graphql';

// Synthetic GraphQL repository nodes for the saved refresh tests (owner `example-org` only).

export function repoNodeJson(id: number, overrides: Record<string, unknown> = {}) {
  return {
    __typename: 'Repository',
    id: `R_example_${String(id)}`,
    databaseId: id,
    nameWithOwner: `example-org/saved-${String(id)}`,
    owner: { login: 'example-org' },
    url: `https://github.com/example-org/saved-${String(id)}`,
    description: `Saved repository ${String(id)}`,
    repositoryTopics: { nodes: [{ topic: { name: 'synthetic' } }, { topic: { name: 'saved' } }] },
    primaryLanguage: { name: 'TypeScript' },
    stargazerCount: id % 97,
    isFork: false,
    isArchived: false,
    isPrivate: false,
    createdAt: '2025-01-15T08:00:00Z',
    pushedAt: '2026-10-01T09:59:00Z',
    ...overrides,
  };
}

export type RepoNodeJson = ReturnType<typeof repoNodeJson>;

/** The GitHub fields a refresh writes for `repoNodeJson(id)`. */
export function refreshedFields(id: number) {
  return {
    id,
    nodeId: `R_example_${String(id)}`,
    fullName: `example-org/saved-${String(id)}`,
    ownerLogin: 'example-org',
    htmlUrl: `https://github.com/example-org/saved-${String(id)}`,
    description: `Saved repository ${String(id)}`,
    topics: ['synthetic', 'saved'],
    language: 'TypeScript',
    stargazersCount: id % 97,
    isFork: false,
    isArchived: false,
    isPrivate: false,
    createdAt: '2025-01-15T08:00:00Z',
    pushedAt: '2026-10-01T09:59:00Z',
  };
}

/** A graph that knows these nodes by node id and by full name. */
export function repoGraph(nodes: readonly RepoNodeJson[]): RepoGraph {
  return {
    byNodeId: new Map(nodes.map((node) => [node.id, node])),
    byFullName: new Map(nodes.map((node) => [node.nameWithOwner, node])),
  };
}
