import type { Repo } from '../../src/shared/db/types';

// Synthetic repository records for database and store tests (owner `example-user`).
export function sampleRepo(overrides: Partial<Repo> = {}): Repo {
  return {
    id: 1001,
    nodeId: 'R_example_1001',
    fullName: 'example-user/example-repo',
    ownerLogin: 'example-user',
    htmlUrl: 'https://github.com/example-user/example-repo',
    description: 'A synthetic repository',
    topics: ['browser-extension', 'github'],
    language: 'TypeScript',
    stargazersCount: 42,
    isFork: false,
    isArchived: false,
    isPrivate: false,
    createdAt: '2025-01-15T08:00:00Z',
    pushedAt: '2026-10-01T09:59:00Z',
    starredAt: '2026-10-30T12:00:00Z',
    sources: { starred: true, owned: false },
    seen: { starredRunId: 'run-1', ownedRunId: null },
    status: 'active',
    goneAt: null,
    ...overrides,
  };
}
