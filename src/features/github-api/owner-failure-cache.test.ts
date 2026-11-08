// Security review LOW-1 (round 3): the owner bar asks GET /users/{login} as it mounts, so a page
// that pushStates to logins that do not exist must not cost a request each time. A 404, and an
// answer that fails validation, are kept for the same hour as an owner; a server error, a rate
// limit or a network failure is not, so the next look asks again.
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import { TEST_API } from '../../../tests/msw/handlers/github-rest';
import { server } from '../../../tests/msw/server';
import { failureOf, testClient } from '../../../tests/support/github-client';
import { manualClock } from '@/shared/time/clock';
import { GitHubHttpError, GitHubValidationError } from './errors';
import { createOwnerTypeCache, fetchOwner, OWNER_TYPE_TTL_MS } from './owner-repos-api';

function serveUsers(answer: (login: string) => Response): () => number {
  let asked = 0;
  server.use(
    http.get(`${TEST_API}/users/:login`, ({ params }) => {
      asked += 1;
      return answer(String(params.login));
    }),
  );
  return () => asked;
}

describe('fetchOwner with the owner cache', () => {
  it('keeps a 404 and an answer that fails validation for the hour of an owner', async () => {
    const asked = serveUsers((login) =>
      login === 'ghost-org'
        ? HttpResponse.json({ message: 'Not Found' }, { status: 404 })
        : HttpResponse.json({ login: 'someone-else', id: 7, type: 'User' }),
    );
    const clock = manualClock(Date.parse('2026-11-08T10:00:00Z'));
    const cache = createOwnerTypeCache({ clock });
    const client = testClient();

    expect(await failureOf(fetchOwner(client, 'ghost-org', cache))).toBeInstanceOf(GitHubHttpError);
    expect(await failureOf(fetchOwner(client, 'Ghost-Org', cache))).toMatchObject({ status: 404 });
    expect(await failureOf(fetchOwner(client, 'example-org', cache))).toBeInstanceOf(
      GitHubValidationError,
    );
    expect(await failureOf(fetchOwner(client, 'example-org', cache))).toBeInstanceOf(
      GitHubValidationError,
    );
    expect(asked()).toBe(2);

    clock.advance(OWNER_TYPE_TTL_MS + 1);
    await failureOf(fetchOwner(client, 'ghost-org', cache));
    expect(asked()).toBe(3);
  });

  it('asks again after a server error', async () => {
    const asked = serveUsers(() => HttpResponse.json({ message: 'Server Error' }, { status: 500 }));
    const cache = createOwnerTypeCache();

    await failureOf(fetchOwner(testClient(), 'example-org', cache));
    await failureOf(fetchOwner(testClient(), 'example-org', cache));

    expect(asked()).toBe(2);
  });
});
