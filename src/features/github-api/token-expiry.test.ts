import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { rateLimitHeaders, TEST_API } from '../../../tests/msw/handlers/github-rest';
import { server } from '../../../tests/msw/server';
import { testClient as client } from '../../../tests/support/github-client';
import { parseTokenExpiry } from './token-expiry';

const EXPIRY_HEADER = 'github-authentication-token-expiration';

describe('parseTokenExpiry', () => {
  it.each([
    ['2026-12-31 12:00:00 UTC', '2026-12-31T12:00:00.000Z'],
    ['2026-12-31 12:00:00 -0700', '2026-12-31T19:00:00.000Z'],
    ['2026-12-31 12:00:00 +0300', '2026-12-31T09:00:00.000Z'],
    ['2026-12-31 23:30:00 +05:30', '2026-12-31T18:00:00.000Z'],
    ['2027-01-01 00:00:00 GMT', '2027-01-01T00:00:00.000Z'],
    ['  2026-12-31 12:00:00 UTC  ', '2026-12-31T12:00:00.000Z'],
  ])('reads %j as %s', (raw, iso) => {
    expect(parseTokenExpiry(raw)).toBe(iso);
  });

  it.each([
    [null],
    [''],
    ['never'],
    ['2026-12-31'],
    ['2026-12-31T12:00:00Z'],
    ['2026-02-30 12:00:00 UTC'],
    ['2026-12-31 24:00:00 UTC'],
    ['2026-12-31 12:60:00 UTC'],
    ['2026-12-31 12:00:00 PST'],
    ['2026-12-31 12:00:00 +2500'],
    ['0099-12-31 12:00:00 UTC'],
  ])('gives null for %j', (raw) => {
    expect(parseTokenExpiry(raw)).toBeNull();
  });
});

describe('createGitHubClient: the token expiry (D62)', () => {
  function answerWith(expiry: string): void {
    server.use(
      http.get(`${TEST_API}/items`, () =>
        HttpResponse.json([], { headers: { ...rateLimitHeaders(), [EXPIRY_HEADER]: expiry } }),
      ),
    );
  }

  it('reads the expiry header of an answer as an ISO time', async () => {
    answerWith('2026-12-31 12:00:00 -0700');

    const result = await client().getJson('/items', z.array(z.unknown()));

    expect(result.success && result.data.tokenExpiresAt).toBe('2026-12-31T19:00:00.000Z');
  });

  it('gives no expiry for a header it cannot read', async () => {
    answerWith('soon');

    const result = await client().getJson('/items', z.array(z.unknown()));

    expect(result.success && result.data.tokenExpiresAt).toBeNull();
  });
});
