import { describe, expect, it, vi } from 'vitest';
import { loadGitHubFixture, loadGitHubListFixture } from '../../../tests/fixtures/github-api';
import { TEST_API, userHandler, userReposHandler } from '../../../tests/msw/handlers/github-rest';
import { server } from '../../../tests/msw/server';
import { answer, noWait, sequence } from '../../../tests/support/github-client';
import { http, HttpResponse, type JsonBodyType } from 'msw';
import { fixedClock } from '@/shared/time/clock';
import { GitHubAuthError, GitHubNetworkError } from '@/features/github-api/errors';
import { authProfileSchema, parseToken, type GitHubToken } from './token-schema';
import { toAuthProfile, verifyToken } from './verify-token';

const FAKE_TOKEN = 'fake_token_for_tests_0001';
const user = loadGitHubFixture('user') as JsonBodyType;
const owned = loadGitHubListFixture('user-repos-page');
const publicOnly = owned.filter(
  (item) => typeof item === 'object' && item !== null && 'private' in item && !item.private,
);

function token(): GitHubToken {
  const parsed = parseToken(FAKE_TOKEN);
  if (!parsed.success) {
    throw new Error('Test token must be valid.');
  }
  return parsed.data;
}

const options = { baseUrl: TEST_API, wait: noWait() };

describe('verifyToken', () => {
  it('returns the login, private access and, for a fine-grained token, no star writes', async () => {
    server.use(userHandler(user), userReposHandler(owned));

    expect(await verifyToken(token(), options)).toEqual({
      success: true,
      data: {
        login: 'example-user',
        canReadPrivate: true,
        canWriteStars: false,
        expiresAt: null,
      },
    });
  });

  it('reads the token expiry that GitHub sends with the user (D62)', async () => {
    server.use(
      userHandler(user, { expiresAt: '2026-12-31 12:00:00 UTC' }),
      userReposHandler(owned),
    );

    const verified = await verifyToken(token(), options);

    expect(verified.success && verified.data.expiresAt).toBe('2026-12-31T12:00:00.000Z');
  });

  it('sends the token as a bearer token and probes one private repository without type', async () => {
    const seen = vi.fn<(request: Request) => void>();
    server.use(userHandler(user), userReposHandler(owned, { onRequest: seen }));

    await verifyToken(token(), options);

    const request = seen.mock.calls[0]?.[0];
    const params = new URL(request?.url ?? TEST_API).searchParams;
    expect(request?.headers.get('authorization')).toBe(`Bearer ${FAKE_TOKEN}`);
    expect(params.get('visibility')).toBe('private');
    expect(params.get('per_page')).toBe('1');
    expect(params.has('type')).toBe(false);
  });

  it('reads no private access when the token sees no private repository', async () => {
    server.use(userHandler(user), userReposHandler(publicOnly));

    const verified = await verifyToken(token(), options);

    expect(verified.success && verified.data.canReadPrivate).toBe(false);
  });

  it('reads no private access when GitHub refuses the repository list', async () => {
    server.use(userHandler(user));
    sequence('/user/repos', [() => answer(403, { message: 'Resource not accessible' })]);

    const verified = await verifyToken(token(), options);

    expect(verified).toMatchObject({ success: true, data: { canReadPrivate: false } });
  });

  it.each([
    ['public_repo, read:user', true],
    ['repo', true],
    ['read:user, user:email', false],
    ['', false],
  ])('reads star writes from the classic token scopes %j', async (scopes, expected) => {
    server.use(userHandler(user, { scopes }), userReposHandler(owned));

    const verified = await verifyToken(token(), options);

    expect(verified.success && verified.data.canWriteStars).toBe(expected);
  });

  it('fails with GitHubAuthError for a rejected token and skips the repository probe', async () => {
    const probe = vi.fn<(request: Request) => void>();
    sequence('/user', [() => answer(401, { message: 'Bad credentials' })]);
    server.use(userReposHandler(owned, { onRequest: probe }));

    const verified = await verifyToken(token(), options);

    expect(!verified.success && verified.error).toBeInstanceOf(GitHubAuthError);
    expect(probe).not.toHaveBeenCalled();
  });

  it('fails instead of guessing when the private probe cannot reach GitHub', async () => {
    server.use(
      userHandler(user),
      http.get(`${TEST_API}/user/repos`, () => HttpResponse.error()),
    );

    const verified = await verifyToken(token(), options);

    expect(!verified.success && verified.error).toBeInstanceOf(GitHubNetworkError);
  });
});

describe('toAuthProfile', () => {
  it('stamps the verification time and leaves Gists and Lists off', () => {
    const now = Date.UTC(2026, 10, 3, 9, 30, 0);
    const profile = toAuthProfile(
      {
        login: 'example-user',
        canReadPrivate: false,
        canWriteStars: true,
        expiresAt: '2026-12-31T12:00:00.000Z',
      },
      fixedClock(now),
    );

    expect(profile).toEqual({
      login: 'example-user',
      verifiedAt: '2026-11-03T09:30:00.000Z',
      canReadPrivate: false,
      canWriteStars: true,
      canGists: false,
      canLists: false,
      expiresAt: '2026-12-31T12:00:00.000Z',
    });
    expect(authProfileSchema.safeParse(profile).success).toBe(true);
  });

  it('records a token without an expiry as null, not as unknown', () => {
    const profile = toAuthProfile(
      { login: 'example-user', canReadPrivate: false, canWriteStars: false, expiresAt: null },
      fixedClock(0),
    );

    expect(profile.expiresAt).toBeNull();
  });
});
