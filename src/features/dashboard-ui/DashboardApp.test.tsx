import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import { storedRepo } from '../../../tests/fixtures/corpus';
import { TEST_API } from '../../../tests/msw/handlers/github-rest';
import { server } from '../../../tests/msw/server';
import { defaultAnswers, playBackground, syncStatus } from '../../../tests/support/background';
import { TEST_TOKEN } from '../../../tests/support/github-client';
import { fixOriginalLook, plain, stubElementWidth } from '../../../tests/support/ui';
import { parseToken } from '@/features/auth/token-schema';
import { createTokenStore } from '@/features/auth/token-store';
import { createRepoStore } from '@/features/corpus/repo-store';
import { SETTINGS_KEY } from '@/features/settings/settings-schema';
import { createSettingsStore } from '@/features/settings/settings-store';
import { getDb } from '@/shared/db/db';
import { en } from '@/shared/i18n/en';
import { he } from '@/shared/i18n/he';
import { DashboardApp } from './DashboardApp';
import { storeHebrew } from '../../../tests/support/settings';

async function connect(): Promise<void> {
  const token = parseToken(TEST_TOKEN);
  if (!token.success) {
    throw new Error('The test token does not parse.');
  }
  await createTokenStore().saveToken(token.data);
}

async function seedRepos(): Promise<void> {
  await createRepoStore(getDb()).putMany([
    storedRepo(1, { fullName: 'example-org/catalog', description: 'A catalog of stars' }),
    storedRepo(2, { fullName: 'example-org/atlas', description: 'Maps and tiles' }),
    storedRepo(3, {
      fullName: 'example-user/dotfiles',
      description: 'Shell settings',
      starredAt: null,
      sources: { starred: false, owned: true },
    }),
  ]);
}

function cardNames(): readonly string[] {
  return within(screen.getByRole('list', { name: he['grid.label'] }))
    .getAllByRole('heading')
    .map((heading) => heading.textContent);
}

beforeEach(async () => {
  await storeHebrew();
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
  await getDb().repos.clear();
  vi.spyOn(fakeBrowser.runtime, 'getManifest').mockReturnValue({
    manifest_version: 3,
    name: 'Repo Organizer for GitHub',
    version: '0.1.0',
  });
  await fixOriginalLook();
});

afterEach(() => {
  document.documentElement.removeAttribute('data-theme');
  document.documentElement.removeAttribute('data-look');
  vi.unstubAllEnvs();
});

describe('DashboardApp', () => {
  it('opens the onboarding in English, left to right, with no language stored (D8)', async () => {
    await fakeBrowser.storage.local.set({ [SETTINGS_KEY]: { look: 'original' } });
    playBackground(defaultAnswers());
    render(<DashboardApp />);

    expect(await screen.findByRole('heading', { level: 1 })).toHaveProperty(
      'textContent',
      en['onboarding.welcome.title'],
    );
    expect(document.documentElement.getAttribute('dir')).toBe('ltr');

    fireEvent.click(
      screen.getByRole('button', {
        name: `${en['language.toggle.label']} ${en['language.toggle.aria']}`,
      }),
    );

    await waitFor(() => {
      expect(document.documentElement.getAttribute('lang')).toBe('he');
    });
    expect(document.documentElement.getAttribute('dir')).toBe('rtl');
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(
      he['onboarding.welcome.title'],
    );
    expect((await fakeBrowser.storage.local.get(SETTINGS_KEY))[SETTINGS_KEY]).toMatchObject({
      locale: 'he',
    });
  });

  // D64: data-look follows the stored look, also when another page switches it.
  it('writes the stored look to the page and follows a switch saved elsewhere', async () => {
    playBackground(defaultAnswers());
    render(<DashboardApp />);
    await screen.findByRole('heading', { level: 1 });
    expect(document.documentElement.getAttribute('data-look')).toBe('original');

    await act(async () => {
      await createSettingsStore().save({ look: 'new' });
    });

    await waitFor(() => {
      expect(document.documentElement.getAttribute('data-look')).toBe('new');
    });
  });

  it('shows the library with the synced repos and asks for an incremental sync (D16)', async () => {
    await connect();
    await seedRepos();
    const seen = playBackground(defaultAnswers());
    render(<DashboardApp />);

    expect(
      await screen.findByRole('heading', { level: 1, name: he['head.all.title'] }),
    ).toBeDefined();
    await waitFor(() => {
      expect(cardNames()).toHaveLength(3);
    });
    expect(seen).toHaveBeenCalledWith({ type: 'sync/start', payload: { mode: 'incremental' } });
  });

  it('searches, filters by the library view and writes both into the hash', async () => {
    await connect();
    await seedRepos();
    playBackground(defaultAnswers());
    render(<DashboardApp />);
    await waitFor(() => {
      expect(cardNames()).toHaveLength(3);
    });

    fireEvent.click(screen.getByRole('button', { name: new RegExp(`^${he['nav.mine']}`) }));
    await waitFor(() => {
      expect(cardNames()).toEqual(['example-user/dotfiles']);
    });
    expect(window.location.hash).toBe('#/?source=owned');

    fireEvent.click(screen.getByRole('button', { name: new RegExp(`^${he['nav.all']}`) }));
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'atlas' } });

    await waitFor(() => {
      expect(cardNames()).toEqual(['example-org/atlas']);
    });
    expect(window.location.hash).toBe('#/?q=atlas');
  });

  it('keeps the compact list mode in settings.v1 and opens the details of a repo', async () => {
    await connect();
    await seedRepos();
    playBackground(defaultAnswers());
    render(<DashboardApp />);
    await waitFor(() => {
      expect(cardNames()).toHaveLength(3);
    });

    fireEvent.click(
      screen.getAllByRole('button', { name: he['view.compact'] })[0] ?? document.body,
    );
    await waitFor(async () => {
      expect((await fakeBrowser.storage.local.get(SETTINGS_KEY))[SETTINGS_KEY]).toMatchObject({
        listMode: 'compact',
      });
    });

    fireEvent.click(await screen.findByRole('button', { name: /atlas/ }));

    const details = await screen.findByRole('complementary', { name: he['details.label'] });
    expect(within(details).getByRole('heading', { level: 2 }).textContent).toBe(
      'example-org/atlas',
    );
    const link = within(details).getByRole('link', { name: new RegExp(he['details.openGitHub']) });
    expect(link.getAttribute('href')).toBe('https://github.com/example-user/repo-2');
    expect(link.getAttribute('rel')).toBe('noopener noreferrer');
  });

  // T7.18: the context menu opens #/capture, which shows the capture of the pending tab, not the
  // library, and starts no sync.
  it('shows the capture of the pending tab at #/capture', async () => {
    await connect();
    await seedRepos();
    window.history.replaceState(null, '', '#/capture');
    const tab = {
      url: 'https://example.com/research',
      title: 'Research',
      source: 'pending',
      stripped: true,
    };
    const answers = defaultAnswers();
    const seen = playBackground((message) =>
      message.type === 'capture/activeTab' ? tab : answers(message),
    );
    render(<DashboardApp />);

    expect(await screen.findByText(tab.url)).toBeDefined();
    expect(screen.getByText(he['capture.source.pending'])).toBeDefined();
    expect(screen.queryByRole('list', { name: he['grid.label'] })).toBeNull();
    expect(seen).not.toHaveBeenCalledWith(expect.objectContaining({ type: 'sync/start' }));
  });

  // T7.22 (security review M3): the injected button of an owner page opens the import here.
  it('shows the owner import of #/owner-import/<login>', async () => {
    await connect();
    window.history.replaceState(null, '', '#/owner-import/example-team');
    const answers = defaultAnswers();
    playBackground((message) =>
      message.type === 'owner/listRepos'
        ? { ownerType: 'Organization', rows: [], hasNext: false, skipped: 0, canWriteStars: true }
        : message.type === 'owner/importStatus'
          ? { status: null }
          : answers(message),
    );
    render(<DashboardApp />);

    const title = he['ownerImport.title'].replace('{login}', 'example-team');
    expect(
      await screen.findByRole('heading', { level: 1, name: (name) => plain(name) === title }),
    ).toBeDefined();
    expect(screen.queryByRole('list', { name: he['grid.label'] })).toBeNull();
  });

  // Security review M3: the injected UI sends deletions to #/repo/<owner>/<name>.
  it('opens the details of the repository of #/repo/<owner>/<name>', async () => {
    await connect();
    await seedRepos();
    window.history.replaceState(null, '', '#/repo/Example-Org/atlas');
    playBackground(defaultAnswers());
    render(<DashboardApp />);

    const details = await screen.findByRole('complementary', { name: he['details.label'] });
    expect(within(details).getByRole('heading', { level: 2 }).textContent).toBe(
      'example-org/atlas',
    );
  });

  it('says a repository of #/repo/... is not in the library, and offers to save it', async () => {
    await connect();
    await seedRepos();
    window.history.replaceState(null, '', '#/repo/example-org/elsewhere');
    playBackground(defaultAnswers());
    render(<DashboardApp />);

    const said = he['repoRoute.missing'].replace('{name}', 'example-org/elsewhere');
    expect(
      await screen.findByText((_, element) => plain(element?.textContent) === said),
    ).toBeDefined();
    expect(screen.getByRole('button', { name: he['repoRoute.save'] })).toBeDefined();
  });

  // Review M3: the details take the focus when they open, and give it back to the card.
  it('moves the focus into the details, and back to the card on Escape or Close', async () => {
    await connect();
    await seedRepos();
    playBackground(defaultAnswers());
    render(<DashboardApp />);
    await waitFor(() => {
      expect(cardNames()).toHaveLength(3);
    });
    const card = screen.getByRole('button', { name: /atlas/ });

    card.focus();
    fireEvent.click(card);
    const details = await screen.findByRole('complementary', { name: he['details.label'] });
    await waitFor(() => {
      expect(document.activeElement).toBe(within(details).getByRole('heading', { level: 2 }));
    });
    fireEvent.keyDown(document.activeElement ?? document.body, { key: 'Escape' });

    expect(screen.queryByRole('complementary', { name: he['details.label'] })).toBeNull();
    expect(document.activeElement).toBe(card);

    fireEvent.click(card);
    fireEvent.click(await screen.findByRole('button', { name: he['details.close'] }));

    expect(screen.queryByRole('complementary', { name: he['details.label'] })).toBeNull();
    expect(document.activeElement).toBe(card);
  });

  // Review L11: a database that cannot be read is an error, not an empty library.
  it('says the repositories could not be read instead of showing an empty library', async () => {
    await connect();
    vi.spyOn(getDb().repos, 'toArray').mockRejectedValue(new Error('The database is broken.'));
    playBackground(defaultAnswers());
    render(<DashboardApp />);

    expect(await screen.findByRole('alert')).toBeDefined();
    expect(screen.queryByText(he['empty.none.title'])).toBeNull();
  });

  it('shows the token banner after GitHub rejected the token, leading to renewing it', async () => {
    await connect();
    await seedRepos();
    playBackground(
      defaultAnswers(
        syncStatus({
          starred: {
            lastError: { code: 'auth', message: 'errors.github.auth', at: '2026-11-03T10:00:00Z' },
          },
        }),
      ),
    );
    render(<DashboardApp />);

    fireEvent.click(await screen.findByRole('button', { name: he['auth.invalid.action'] }));

    // Review L7, D62: straight to renewing the token, whose heading takes the focus.
    expect(window.location.hash).toBe('#/onboarding/renew');
    const heading = await screen.findByRole('heading', {
      level: 1,
      name: he['restore.renew.title'],
    });
    await waitFor(() => {
      expect(document.activeElement).toBe(heading);
    });
  });

  // Review M7: a failed save of a header control is said, next to the header.
  it('says so when a setting chosen in the header could not be saved', async () => {
    playBackground(defaultAnswers());
    render(<DashboardApp />);
    await screen.findByRole('heading', { level: 1 });
    vi.spyOn(fakeBrowser.storage.local, 'set').mockRejectedValue(new Error('The disk is full.'));

    fireEvent.click(screen.getByRole('radio', { name: he['theme.dark'] }));

    expect((await screen.findByRole('alert')).textContent).toBe(he['errors.settings.storage']);
  });

  it('opens the settings route and applies a theme at once', async () => {
    window.history.replaceState(null, '', '#/settings');
    playBackground(defaultAnswers());
    render(<DashboardApp />);

    fireEvent.click(await screen.findByRole('radio', { name: he['theme.dark'] }));

    expect(document.documentElement.getAttribute('data-theme')).toBe('dark');
    expect(plain(screen.getByRole('heading', { level: 1 }).textContent)).toBe(he['settings.title']);
  });

  // Round 29: "Manage the tags" in the tags' shelf opens #/settings/tags: the settings, at their
  // tags, with the header's way back to the library as on #/settings.
  it('opens the settings at their tags on #/settings/tags', async () => {
    window.history.replaceState(null, '', '#/settings/tags');
    playBackground(defaultAnswers());
    render(<DashboardApp />);

    const tags = await screen.findByRole('heading', { level: 2, name: he['tags.manager.title'] });
    expect(plain(screen.getByRole('heading', { level: 1 }).textContent)).toBe(he['settings.title']);
    await waitFor(() => {
      expect(document.activeElement).toBe(tags);
    });
    expect(screen.getByRole('link', { name: he['header.library'] }).getAttribute('href')).toBe(
      '#/',
    );
  });

  it('opens the notes Gist sync left to review at #/conflicts (T8.09)', async () => {
    window.history.replaceState(null, '', '#/conflicts');
    playBackground((message) =>
      message.type === 'gist/conflicts' ? { conflicts: [], total: 0 } : defaultAnswers()(message),
    );
    render(<DashboardApp />);

    expect(await screen.findByText(he['gistUi.notes.empty'])).toBeTruthy();
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(he['gistUi.notes.title']);
  });
});
