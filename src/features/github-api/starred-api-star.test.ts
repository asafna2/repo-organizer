import { HttpResponse, http } from 'msw';
import { describe, expect, it } from 'vitest';
import { testClient } from '../../../tests/support/github-client';
import { TEST_API } from '../../../tests/msw/handlers/github-rest';
import { server } from '../../../tests/msw/server';
import { GitHubHttpError, GitHubValidationError } from './errors';
import { starRepo } from './starred-api';

// T3.25: starring from the dashboard is `PUT /user/starred/{owner}/{repo}` on the API base, with
// no body; GitHub answers 204. Any other answer is a typed error, and a name that is not
// owner/name sends nothing.

describe('starRepo', () => {
  it('puts the star and accepts 204', async () => {
    let seen = '';
    server.use(
      http.put(`${TEST_API}/user/starred/example-org/tool`, ({ request }) => {
        seen = `${request.method} ${request.headers.get('authorization') === null ? 'no' : 'with'} token`;
        return new HttpResponse(null, { status: 204 });
      }),
    );

    expect(await starRepo(testClient(), 'example-org/tool')).toEqual({
      success: true,
      data: undefined,
    });
    expect(seen).toBe('PUT with token');
  });

  it('returns the status of a refusal as a typed error', async () => {
    server.use(
      http.put(`${TEST_API}/user/starred/example-org/tool`, () =>
        HttpResponse.json({ message: 'Not Found' }, { status: 404 }),
      ),
    );

    const result = await starRepo(testClient(), 'example-org/tool');
    expect(result.success).toBe(false);
    expect(result.success ? null : result.error).toBeInstanceOf(GitHubHttpError);
  });

  it('sends nothing for a name that is not owner/name', async () => {
    const result = await starRepo(testClient(), 'not a name');

    expect(result.success ? null : result.error).toBeInstanceOf(GitHubValidationError);
  });

  // Review L3: a dot segment would move the request to another path of the API host.
  it.each(['../user', 'example-org/..', 'example-org/.', './tool', '-bad/tool', 'a_b/tool'])(
    'sends nothing for %s, which GitHub would not name a repository',
    async (fullName) => {
      const result = await starRepo(testClient(), fullName);

      expect(result.success ? null : result.error).toBeInstanceOf(GitHubValidationError);
    },
  );
});
