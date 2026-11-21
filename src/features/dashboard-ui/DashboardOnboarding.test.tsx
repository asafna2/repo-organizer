// Try-out 2026-11-21: after connecting a token the user left the first-sync step, came back to
// `#/onboarding` and saw Welcome again. A connected user resumes at the first sync, or goes to the
// library once it is done; a first-time user still starts at Welcome.
import { render, screen, waitFor } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import { TEST_API } from '../../../tests/msw/handlers/github-rest';
import { server } from '../../../tests/msw/server';
import { defaultAnswers, playBackground, syncStatus } from '../../../tests/support/background';
import { TEST_TOKEN } from '../../../tests/support/github-client';
import { stubElementWidth } from '../../../tests/support/ui';
import { parseToken } from '@/features/auth/token-schema';
import { createTokenStore } from '@/features/auth/token-store';
import { getDb } from '@/shared/db/db';
import { he } from '@/shared/i18n/he';
import { DashboardApp } from './DashboardApp';

const DONE_AT = '2026-11-20T09:00:00.000Z';
const DONE = { lastSuccessAt: DONE_AT };

async function connect(): Promise<void> {
  const token = parseToken(TEST_TOKEN);
  if (!token.success) {
    throw new Error('The test token does not parse.');
  }
  await createTokenStore().saveToken(token.data);
}

function heading(name: string) {
  return screen.findByRole('heading', { level: 1, name });
}

beforeEach(async () => {
  fakeBrowser.reset();
  stubElementWidth(1000);
  vi.stubGlobal('scrollTo', vi.fn());
  vi.stubEnv('WXT_GITHUB_API_BASE', TEST_API);
  server.use(
    http.get(`${TEST_API}/rate_limit`, () =>
      HttpResponse.json({ resources: { core: { limit: 5000, remaining: 5000, reset: 1 } } }),
    ),
  );
  window.history.replaceState(null, '', '#/onboarding');
  localStorage.clear();
  await getDb().repos.clear();
  vi.spyOn(fakeBrowser.runtime, 'getManifest').mockReturnValue({
    manifest_version: 3,
    name: 'Repo Organizer for GitHub',
    version: '0.1.0',
  });
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  window.history.replaceState(null, '', '#');
});

describe('returning to #/onboarding', () => {
  it('keeps Welcome for a first-time user', async () => {
    playBackground(defaultAnswers());
    render(<DashboardApp />);

    expect(await heading(he['onboarding.welcome.title'])).toBeDefined();
  });

  it('resumes a connected user at the first sync while it runs, never at Welcome', async () => {
    await connect();
    playBackground(defaultAnswers(syncStatus({ running: true })));
    render(<DashboardApp />);

    expect(await heading(he['onboarding.sync.title'])).toBeDefined();
    expect(screen.queryByText(he['onboarding.welcome.title'])).toBeNull();
    expect(window.location.hash).toBe('#/onboarding');
  });

  it('resumes at the first sync when no sync has finished yet', async () => {
    await connect();
    playBackground(defaultAnswers(syncStatus()));
    render(<DashboardApp />);

    expect(await heading(he['onboarding.sync.title'])).toBeDefined();
  });

  it('stays on the first sync while its second source is still read', async () => {
    await connect();
    playBackground(defaultAnswers(syncStatus({ running: true, starred: DONE })));
    render(<DashboardApp />);

    expect(await heading(he['onboarding.sync.title'])).toBeDefined();
    await new Promise((resolve) => {
      setTimeout(resolve, 50);
    });
    expect(window.location.hash).toBe('#/onboarding');
  });

  it('goes to the library when the first sync is done', async () => {
    await connect();
    playBackground(defaultAnswers(syncStatus({ starred: DONE, owned: DONE })));
    render(<DashboardApp />);

    expect(await heading(he['head.all.title'])).toBeDefined();
    expect(screen.queryByText(he['onboarding.welcome.title'])).toBeNull();
  });

  it('goes to the library during a later sync, once both sources were read', async () => {
    await connect();
    playBackground(defaultAnswers(syncStatus({ running: true, starred: DONE, owned: DONE })));
    render(<DashboardApp />);

    expect(await heading(he['head.all.title'])).toBeDefined();
  });

  it('still opens the token step to replace a token, also after the first sync', async () => {
    await connect();
    window.history.replaceState(null, '', '#/onboarding/token');
    playBackground(defaultAnswers(syncStatus({ starred: DONE, owned: DONE })));
    render(<DashboardApp />);

    expect(await heading(he['onboarding.token.title'])).toBeDefined();
    await new Promise((resolve) => {
      setTimeout(resolve, 50);
    });
    expect(window.location.hash).toBe('#/onboarding/token');
  });

  it('does not move a user who connects during the wizard off their step', async () => {
    playBackground(defaultAnswers(syncStatus({ starred: DONE, owned: DONE })));
    render(<DashboardApp />);
    await heading(he['onboarding.welcome.title']);

    await connect();
    await new Promise((resolve) => {
      setTimeout(resolve, 50);
    });

    await waitFor(() => {
      expect(window.location.hash).toBe('#/onboarding');
    });
    expect(await heading(he['onboarding.welcome.title'])).toBeDefined();
  });
});
