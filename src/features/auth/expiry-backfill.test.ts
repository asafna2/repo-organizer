import { http, HttpResponse } from 'msw';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import { TEST_API, userHandler } from '../../../tests/msw/handlers/github-rest';
import { server } from '../../../tests/msw/server';
import { connectGistToken } from '../../../tests/support/gist-ui';
import { backfillExpiry } from './expiry-backfill';
import type { AuthProfile } from './token-schema';
import { createTokenStore } from './token-store';

// D62, R9: a profile saved before the extension read the token's expiry has none. The library
// asks GitHub once with the stored token and saves the answer, null for a token without one.

const PROFILE: AuthProfile = {
  login: 'example-user',
  verifiedAt: '2026-11-03T09:30:00.000Z',
  canReadPrivate: true,
  canWriteStars: false,
  canGists: true,
  canLists: false,
};

const USER = { login: 'example-user', id: 501 };

async function storedProfile(): Promise<AuthProfile | null> {
  const loaded = await createTokenStore().loadProfile();
  return loaded.success ? loaded.data : null;
}

beforeEach(async () => {
  fakeBrowser.reset();
  vi.stubEnv('WXT_GITHUB_API_BASE', TEST_API);
  await connectGistToken();
  await createTokenStore().saveProfile(PROFILE);
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('backfillExpiry', () => {
  it("saves the token's expiry into a profile that had none", async () => {
    server.use(userHandler(USER, { expiresAt: '2027-01-30 12:00:00 UTC' }));

    await backfillExpiry();

    expect(await storedProfile()).toEqual({ ...PROFILE, expiresAt: '2027-01-30T12:00:00.000Z' });
  });

  it('saves null for a token without an expiry, so it is not asked again', async () => {
    server.use(userHandler(USER));

    await backfillExpiry();

    expect(await storedProfile()).toEqual({ ...PROFILE, expiresAt: null });
  });

  it('changes nothing when GitHub does not answer, to ask on the next visit', async () => {
    server.use(http.get(`${TEST_API}/user`, () => HttpResponse.json({}, { status: 502 })));

    await backfillExpiry();

    expect(await storedProfile()).toEqual(PROFILE);
  });

  it('leaves the profile of another account alone', async () => {
    server.use(
      userHandler({ login: 'someone-else', id: 9 }, { expiresAt: '2027-01-30 12:00:00 UTC' }),
    );

    await backfillExpiry();

    expect(await storedProfile()).toEqual(PROFILE);
  });

  it('keeps an expiry the profile got meanwhile', async () => {
    const renewed = { ...PROFILE, expiresAt: '2027-03-01T00:00:00.000Z' };
    server.use(
      http.get(`${TEST_API}/user`, async () => {
        await createTokenStore().saveProfile(renewed);
        return HttpResponse.json(USER, {
          headers: { 'github-authentication-token-expiration': '2027-01-30 12:00:00 UTC' },
        });
      }),
    );

    await backfillExpiry();

    expect(await storedProfile()).toEqual(renewed);
  });

  // Review F5c: the answer belongs to the token that asked. A token saved during the ask has a
  // newer verifiedAt, and its profile is left as it is, even one that lacks an expiry.
  it('writes nothing when a token was saved while GitHub answered', async () => {
    const saved = { ...PROFILE, verifiedAt: '2026-12-24T10:00:00.000Z' };
    server.use(
      http.get(`${TEST_API}/user`, async () => {
        await createTokenStore().saveProfile(saved);
        return HttpResponse.json(USER, {
          headers: { 'github-authentication-token-expiration': '2027-01-30 12:00:00 UTC' },
        });
      }),
    );

    await backfillExpiry();

    expect(await storedProfile()).toEqual(saved);
  });

  it('asks nothing for a profile that has its expiry', async () => {
    await createTokenStore().saveProfile({ ...PROFILE, expiresAt: null });
    const asked = vi.fn();
    server.use(
      http.get(`${TEST_API}/user`, () => {
        asked();
        return HttpResponse.json(USER);
      }),
    );

    await backfillExpiry();

    expect(asked).not.toHaveBeenCalled();
  });

  it('asks nothing without a stored token', async () => {
    await createTokenStore().clearToken();
    const asked = vi.fn();
    server.use(
      http.get(`${TEST_API}/user`, () => {
        asked();
        return HttpResponse.json(USER);
      }),
    );

    await backfillExpiry();

    expect(asked).not.toHaveBeenCalled();
  });
});
