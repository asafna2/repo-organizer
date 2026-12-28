import { render, screen, waitFor } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { expect, vi } from 'vitest';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import { parseToken } from '../../src/features/auth/token-schema';
import { createTokenStore } from '../../src/features/auth/token-store';
import { DashboardApp } from '../../src/features/dashboard-ui/DashboardApp';
import { getDb } from '../../src/shared/db/db';
import { he } from '../../src/shared/i18n/he';
import { TEST_API } from '../msw/handlers/github-rest';
import { server } from '../msw/server';
import { defaultAnswers, playBackground } from './background';
import { TEST_TOKEN } from './github-client';
import { plain, stubElementWidth } from './ui';
import { storeHebrew } from './settings';

// Shared steps of the new look's library tests (jsdom, D64): a connected account, a page 1000px
// wide with no repositories yet, the dashboard opened on the library, and a card's button by the
// name of its repository.

export async function connectAccount(): Promise<void> {
  const token = parseToken(TEST_TOKEN);
  if (!token.success) {
    throw new Error('The test token does not parse.');
  }
  await createTokenStore().saveToken(token.data);
}

/** Before each test: the page's width, the API's base and its rate limit, an empty library. */
export async function prepareLibraryPage(): Promise<void> {
  stubElementWidth(1000);
  vi.stubGlobal('scrollTo', vi.fn());
  vi.stubEnv('WXT_GITHUB_API_BASE', TEST_API);
  server.use(
    http.get(`${TEST_API}/rate_limit`, () =>
      HttpResponse.json({ resources: { core: { limit: 5000, remaining: 5000, reset: 1 } } }),
    ),
  );
  window.history.replaceState(null, '', '#');
  localStorage.clear();
  // D8: these tests read the library in Hebrew, which a fresh profile no longer opens in.
  await storeHebrew();
  await getDb().repos.clear();
  vi.spyOn(fakeBrowser.runtime, 'getManifest').mockReturnValue({
    manifest_version: 3,
    name: 'Repo Organizer for GitHub',
    version: '0.1.0',
  });
}

/** After each test: what the page left on the document. */
export function cleanLibraryPage(): void {
  // The modal opening one test gives jsdom (it has none).
  Reflect.deleteProperty(HTMLDialogElement.prototype, 'showModal');
  document.documentElement.removeAttribute('data-theme');
  document.documentElement.removeAttribute('data-look');
  vi.unstubAllEnvs();
}

/** Opens the dashboard on the library in the new look and waits for its `cards`. */
export async function openNewLibrary(cards: number): Promise<void> {
  playBackground(defaultAnswers());
  render(<DashboardApp />);
  await screen.findByRole('heading', { level: 1, name: he['head.all.title'] });
  await waitFor(() => {
    expect(document.querySelectorAll('.rn-card')).toHaveLength(cards);
  });
}

export function cardButton(fullName: string): HTMLElement {
  return screen.getByRole('button', {
    name: (name) => plain(name) === plain(he['card.open'].replace('{name}', fullName)),
  });
}
