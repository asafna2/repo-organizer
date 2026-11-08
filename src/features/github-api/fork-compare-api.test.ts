// Round 3, the user's item 17 (T11.06 brought forward): how one of the viewer's forks stands
// against its upstream. `GET /repos/{fork}` names the upstream (`parent`) and both default
// branches; `GET /repos/{parent}/compare/{parentBranch}...{forkOwner}:{forkBranch}` counts the
// commits each side lacks. A fork without a parent, or a compare GitHub cannot make (a missing
// branch, no common history), is an answer with no state, never a failure.
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import { restRepoJson } from '../../../tests/fixtures/corpus';
import { TEST_API } from '../../../tests/msw/handlers/github-rest';
import { server } from '../../../tests/msw/server';
import { testClient } from '../../../tests/support/github-client';
import { GitHubHttpError, GitHubValidationError } from './errors';
import { compareForkWithParent, comparePath } from './fork-compare-api';

const FORK = 'example-user/tool';
const PARENT = 'example-org/tool';

function forkJson(overrides: Record<string, unknown> = {}) {
  return restRepoJson(7, {
    name: 'tool',
    full_name: FORK,
    fork: true,
    default_branch: 'main',
    parent: { ...restRepoJson(8, { name: 'tool', full_name: PARENT }), default_branch: 'trunk' },
    ...overrides,
  });
}

function serve(fork: unknown, compare: () => Response) {
  let asked: readonly string[] = [];
  server.use(
    http.get(`${TEST_API}/repos/example-user/tool`, () => HttpResponse.json(fork as object)),
    http.get(`${TEST_API}/repos/example-org/tool/compare/:basehead`, ({ request }) => {
      const url = new URL(request.url);
      asked = [...asked, `${url.pathname}${url.search}`];
      return compare();
    }),
  );
  return () => asked;
}

const COMPARE = { status: 'diverged', ahead_by: 2, behind_by: 5, total_commits: 2, commits: [] };

describe('compareForkWithParent', () => {
  it('compares the upstream default branch with the fork default branch', async () => {
    const asked = serve(forkJson(), () =>
      HttpResponse.json(COMPARE, { headers: { 'x-ratelimit-remaining': '4321' } }),
    );

    const result = await compareForkWithParent(testClient(), FORK);

    expect(result).toEqual({
      success: true,
      data: {
        parentFullName: PARENT,
        state: 'diverged',
        aheadBy: 2,
        behindBy: 5,
        rateRemaining: 4321,
      },
    });
    expect(asked()).toEqual([
      '/repos/example-org/tool/compare/trunk...example-user:main?per_page=1',
    ]);
  });

  it('answers with no state for a repository without a parent, asking nothing more', async () => {
    const asked = serve(forkJson({ parent: undefined, fork: false }), () =>
      HttpResponse.json(COMPARE),
    );

    const result = await compareForkWithParent(testClient(), FORK);

    expect(result.success && result.data).toMatchObject({ parentFullName: null, state: null });
    expect(asked()).toEqual([]);
  });

  it.each([404, 422])(
    'answers with no state when the compare is refused with %i',
    async (status) => {
      serve(forkJson(), () => HttpResponse.json({ message: 'No common ancestor' }, { status }));

      const result = await compareForkWithParent(testClient(), FORK);

      expect(result.success && result.data).toMatchObject({ parentFullName: PARENT, state: null });
    },
  );

  it('fails when the fork itself cannot be read, and when the compare is malformed', async () => {
    server.use(
      http.get(`${TEST_API}/repos/example-user/gone`, () =>
        HttpResponse.json({ message: 'Not Found' }, { status: 404 }),
      ),
    );
    const gone = await compareForkWithParent(testClient(), 'example-user/gone');
    serve(forkJson(), () => HttpResponse.json({ status: 'sideways', ahead_by: -1 }));
    const malformed = await compareForkWithParent(testClient(), FORK);

    expect(!gone.success && gone.error).toBeInstanceOf(GitHubHttpError);
    expect(!malformed.success && malformed.error).toBeInstanceOf(GitHubValidationError);
  });

  it('refuses a name that is not owner/name before any request', async () => {
    const result = await compareForkWithParent(testClient(), '../etc');

    expect(!result.success && result.error).toBeInstanceOf(GitHubValidationError);
  });
});

describe('comparePath', () => {
  it('encodes each part, keeps the slashes of a branch name, and asks one commit', () => {
    expect(comparePath('example-org/tool', 'release/2.x', 'example-user', 'fix #1')).toBe(
      '/repos/example-org/tool/compare/release/2.x...example-user:fix%20%231?per_page=1',
    );
  });
});
