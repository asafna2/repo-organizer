// Shared helpers for the tests of the fork status check (round 3, the user's item 17): the
// viewer's own forks as repository rows, their status rows, and msw handlers for
// `GET /repos/example-user/{fork}` and the compare against example-org's upstream of the same name.
import { http, HttpResponse } from 'msw';
import type { ForkStatus } from '../../src/shared/db/types';
import { restRepoJson } from '../fixtures/corpus';
import { sampleRepo } from '../fixtures/repos';
import { TEST_API } from '../msw/handlers/github-rest';
import { server } from '../msw/server';

export const FORK_NOW = Date.parse('2026-11-08T12:00:00.000Z');
export const HOUR = 60 * 60_000;

export function ownFork(id: number, overrides: Parameters<typeof sampleRepo>[0] = {}) {
  return sampleRepo({
    id,
    nodeId: `R_fork_${String(id)}`,
    fullName: `example-user/fork-${String(id)}`,
    ownerLogin: 'example-user',
    htmlUrl: `https://github.com/example-user/fork-${String(id)}`,
    isFork: true,
    starredAt: null,
    sources: { starred: false, owned: true },
    ...overrides,
  });
}

export function statusOf(id: number, fields: Partial<ForkStatus> = {}): ForkStatus {
  return {
    repoId: id,
    fullName: `example-user/fork-${String(id)}`,
    parentFullName: `example-org/fork-${String(id)}`,
    parentKey: `example-org/fork-${String(id)}`,
    state: 'identical',
    aheadBy: 0,
    behindBy: 0,
    checkedAt: new Date(FORK_NOW - 2 * HOUR).toISOString(),
    ...fields,
  };
}

export interface ServeForksOptions {
  /** The compare answer of a fork, or null for "behind by its id". */
  readonly compare?: (name: string) => Response | null;
  /** The default branch of a fork; `main` by default. */
  readonly branch?: (name: string) => string;
}

/** Every fork's upstream is example-org/<same name>, behind by its id; returns what was asked. */
export function serveForks(options: ServeForksOptions = {}): () => readonly string[] {
  const { compare = () => null, branch = () => 'main' } = options;
  let asked: readonly string[] = [];
  server.use(
    http.get(`${TEST_API}/repos/example-user/:name`, ({ params }) => {
      const name = String(params.name);
      asked = [...asked, `repo ${name}`];
      const parent = {
        ...restRepoJson(9, { name, full_name: `example-org/${name}` }),
        default_branch: 'main',
      };
      return HttpResponse.json(
        restRepoJson(1, {
          name,
          full_name: `example-user/${name}`,
          fork: true,
          default_branch: branch(name),
          parent,
        }),
      );
    }),
    http.get(`${TEST_API}/repos/example-org/:name/compare/:basehead`, ({ params }) => {
      const name = String(params.name);
      asked = [...asked, `compare ${name}`];
      const behind = Number(name.replace('fork-', ''));
      return (
        compare(name) ??
        HttpResponse.json(
          { status: 'behind', ahead_by: 0, behind_by: behind, total_commits: 0, commits: [] },
          { headers: { 'x-ratelimit-remaining': '4000' } },
        )
      );
    }),
  );
  return () => asked;
}
