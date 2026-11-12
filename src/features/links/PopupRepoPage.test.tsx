import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import { storedRepo } from '../../../tests/fixtures/corpus';
import { repoGraph, repoNodeJson } from '../../../tests/fixtures/repo-nodes';
import { GRAPHQL_URL, repoGraphHandler } from '../../../tests/msw/handlers/github-graphql';
import { TEST_API, rateLimitHeaders } from '../../../tests/msw/handlers/github-rest';
import { server } from '../../../tests/msw/server';
import { TEST_TOKEN } from '../../../tests/support/github-client';
import { plain } from '../../../tests/support/ui';
import { parseToken } from '@/features/auth/token-schema';
import { createTokenStore } from '@/features/auth/token-store';
import { createRepoStore } from '@/features/corpus/repo-store';
import { getDb } from '@/shared/db/db';
import { he } from '@/shared/i18n/he';
import type { CapturedTab } from '@/shared/messaging/protocol-library';
import { ok } from '@/shared/result';
import { PopupApp } from './PopupApp';

// Try-out 2026-11-12 (D58): on a repository page the popup leads with that repository: one click
// saves it in the library (no question about a destination), then the dashboard opens at its
// details and the popup closes; one already in the library offers "Edit" there instead. Saving
// the page as a link stays one click away, folded, and does not pick the page's own repository.

function tabAt(url: string): CapturedTab {
  return { url, title: 'A repository', source: 'tab', stripped: false };
}

async function connect(): Promise<void> {
  const token = parseToken(TEST_TOKEN);
  if (!token.success) {
    throw new Error('The test token does not parse.');
  }
  await createTokenStore().saveToken(token.data);
}

function renderPopup(url: string) {
  const openDashboard = vi.fn(() => Promise.resolve());
  const close = vi.fn();
  render(
    <PopupApp
      readTab={() => Promise.resolve(ok(tabAt(url)))}
      openDashboard={openDashboard}
      close={close}
    />,
  );
  return { openDashboard, close };
}

const repoSection = () => screen.findByRole('region', { name: he['popup.repo.title'] });

beforeEach(async () => {
  fakeBrowser.reset();
  vi.stubEnv('WXT_GITHUB_API_BASE', TEST_API);
  const db = getDb();
  await Promise.all([db.repos.clear(), db.savedRepos.clear(), db.folders.clear()]);
  await createRepoStore(db).putMany([storedRepo(1, { fullName: 'example-org/atlas' })]);
  document.head.replaceChildren(document.createElement('title'));
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('the popup on a repository page', () => {
  it('saves a repository that is not in the library in one click, then opens it', async () => {
    await connect();
    server.use(repoGraphHandler(repoGraph([repoNodeJson(7)])));
    const { openDashboard, close } = renderPopup('https://github.com/example-org/saved-7/pulls');

    const section = await repoSection();
    expect(plain(section.textContent)).toContain('example-org/saved-7');
    expect(within(section).getByText(he['popup.repo.notInLibrary'])).toBeDefined();
    fireEvent.click(within(section).getByRole('button', { name: he['popup.repo.save'] }));

    await waitFor(() => {
      expect(close).toHaveBeenCalledOnce();
    });
    expect(openDashboard).toHaveBeenCalledExactlyOnceWith('#/repo/example-org/saved-7?saved=new');
    expect(await getDb().savedRepos.get(7)).toMatchObject({ fullName: 'example-org/saved-7' });
  });

  it('offers to edit a repository the library has, at its details', async () => {
    const { openDashboard, close } = renderPopup('https://github.com/Example-Org/Atlas');

    const section = await repoSection();
    expect(within(section).getByText(he['popup.repo.inLibrary'])).toBeDefined();
    expect(within(section).queryByRole('button', { name: he['popup.repo.save'] })).toBeNull();
    fireEvent.click(within(section).getByRole('button', { name: he['popup.repo.edit'] }));

    await waitFor(() => {
      expect(close).toHaveBeenCalledOnce();
    });
    expect(openDashboard).toHaveBeenCalledExactlyOnceWith('#/repo/example-org/atlas');
  });

  it('folds the link capture away, and does not pick the page repository in it', async () => {
    renderPopup('https://github.com/example-org/atlas/issues/3');
    await repoSection();
    const toggle = screen.getByRole('button', { name: he['popup.repo.linkToggle'] });
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    expect(screen.queryByRole('button', { name: he['capture.save'] })).toBeNull();

    fireEvent.click(toggle);

    expect(toggle.getAttribute('aria-expanded')).toBe('true');
    const atlas = await screen.findByRole('checkbox', { name: 'example-org/atlas' });
    expect((atlas as HTMLInputElement).checked).toBe(false);
    const save = screen.getByRole('button', { name: he['capture.save'] });
    const dialog = screen.getByRole('dialog', { name: he['capture.dialog'] });
    expect(dialog.querySelector('.overflow-y-auto')?.contains(save)).toBe(false);
  });

  it('says to connect a token first, and opens the token settings', async () => {
    const { openDashboard, close } = renderPopup('https://github.com/example-org/saved-7');
    const section = await repoSection();

    fireEvent.click(within(section).getByRole('button', { name: he['popup.repo.save'] }));

    expect(plain((await within(section).findByRole('alert')).textContent)).toBe(
      he['errors.saved.noToken'],
    );
    fireEvent.click(within(section).getByRole('button', { name: he['popup.repo.tokenSettings'] }));
    await waitFor(() => {
      expect(close).toHaveBeenCalledOnce();
    });
    expect(openDashboard).toHaveBeenCalledExactlyOnceWith('#/onboarding/token');
  });

  it('says when GitHub has no such repository, and saves nothing', async () => {
    await connect();
    server.use(repoGraphHandler(repoGraph([])));
    const { close } = renderPopup('https://github.com/example-org/nothing');
    const section = await repoSection();

    fireEvent.click(within(section).getByRole('button', { name: he['popup.repo.save'] }));

    expect(plain((await within(section).findByRole('alert')).textContent)).toBe(
      he['errors.saved.notFound'].replace('{name}', 'example-org/nothing'),
    );
    expect(close).not.toHaveBeenCalled();
    expect(await getDb().savedRepos.count()).toBe(0);
  });

  it('says when the request limit was reached, and when to try again', async () => {
    await connect();
    server.use(
      http.post(GRAPHQL_URL, () =>
        HttpResponse.json(
          { message: 'API rate limit exceeded' },
          { status: 403, headers: rateLimitHeaders(0, 1_900_000_000) },
        ),
      ),
    );
    renderPopup('https://github.com/example-org/saved-7');
    const section = await repoSection();

    fireEvent.click(within(section).getByRole('button', { name: he['popup.repo.save'] }));

    const alert = plain((await within(section).findByRole('alert')).textContent);
    expect(alert).toContain(he['errors.saved.rateLimit'].split('{time}')[0] ?? '');
    expect(alert).not.toContain('{time}');
  });

  it('says when GitHub cannot be reached', async () => {
    await connect();
    server.use(http.post(GRAPHQL_URL, () => HttpResponse.error()));
    renderPopup('https://github.com/example-org/saved-7');
    const section = await repoSection();

    fireEvent.click(within(section).getByRole('button', { name: he['popup.repo.save'] }));

    expect(plain((await within(section).findByRole('alert')).textContent)).toBe(
      he['errors.saved.network'],
    );
  });

  it('offers the quick save with an empty library too', async () => {
    await getDb().repos.clear();
    renderPopup('https://github.com/example-org/saved-7');

    expect(await repoSection()).toBeDefined();
    fireEvent.click(screen.getByRole('button', { name: he['popup.repo.linkToggle'] }));
    expect(await screen.findByText(he['capture.emptyLibrary'])).toBeDefined();
  });
});

describe('the popup elsewhere', () => {
  it.each(['https://github.com/settings/profile', 'https://example.com/page'])(
    'shows the link capture as before on %s',
    async (url) => {
      renderPopup(url);

      expect(await screen.findByRole('button', { name: he['capture.save'] })).toBeDefined();
      expect(screen.queryByRole('region', { name: he['popup.repo.title'] })).toBeNull();
    },
  );
});
