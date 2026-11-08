import { HttpResponse, http } from 'msw';
import { describe, expect, it } from 'vitest';
import { testClient } from '../../../tests/support/github-client';
import { TEST_API } from '../../../tests/msw/handlers/github-rest';
import { server } from '../../../tests/msw/server';
import { GitHubHttpError, GitHubValidationError } from './errors';
import { unstarRepo } from './starred-api';

// T6.07: a bulk unstar is `DELETE /user/starred/{owner}/{repo}` on the API base, with no body;
// GitHub answers 204. It needs the optional Starring write permission: any other answer is a
// typed error, and a name that is not owner/name sends nothing.

describe('unstarRepo', () => {
  it('deletes the star with the token and no body, and accepts 204', async () => {
    let seen = '';
    server.use(
      http.delete(`${TEST_API}/user/starred/example-org/tool`, async ({ request }) => {
        const body = await request.text();
        const token = request.headers.get('authorization') === null ? 'no' : 'with';
        seen = `${request.method} ${token} token, body ${String(body.length)}`;
        return new HttpResponse(null, { status: 204 });
      }),
    );

    expect(await unstarRepo(testClient(), 'example-org/tool')).toEqual({
      success: true,
      data: undefined,
    });
    expect(seen).toBe('DELETE with token, body 0');
  });

  it('returns a refusal (403 without the permission) as a typed error', async () => {
    server.use(
      http.delete(`${TEST_API}/user/starred/example-org/tool`, () =>
        HttpResponse.json(
          { message: 'Resource not accessible by personal access token' },
          { status: 403 },
        ),
      ),
    );

    const result = await unstarRepo(testClient(), 'example-org/tool');

    expect(result.success ? null : result.error).toBeInstanceOf(GitHubHttpError);
    expect(result.success ? null : (result.error as GitHubHttpError).status).toBe(403);
  });

  it('sends nothing for a name that is not owner/name', async () => {
    const result = await unstarRepo(testClient(), 'not a name');

    expect(result.success ? null : result.error).toBeInstanceOf(GitHubValidationError);
  });

  // Phase 5 review L3, as for starRepo: a dot segment would move the request to another path.
  it.each(['../user', 'example-org/..', 'example-org/.', './tool', '-bad/tool', 'a_b/tool'])(
    'sends nothing for %s, which GitHub would not name a repository',
    async (fullName) => {
      const result = await unstarRepo(testClient(), fullName);

      expect(result.success ? null : result.error).toBeInstanceOf(GitHubValidationError);
    },
  );
});
