// Try-out 2026-11-12 (D58): a repository saved from the popup or from the sidebar's "Save a
// repository" opens in the details at once, and the details say that it was just saved (or that
// the library had it already). The details stand out: a strip in the active state names them.
// A repository saved from the popup may reach this tab a moment after the route does, so the
// route waits for it instead of calling it missing.
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import { storedRepo } from '../../../tests/fixtures/corpus';
import { repoGraph, repoNodeJson } from '../../../tests/fixtures/repo-nodes';
import { repoGraphHandler } from '../../../tests/msw/handlers/github-graphql';
import { TEST_API } from '../../../tests/msw/handlers/github-rest';
import { server } from '../../../tests/msw/server';
import { defaultAnswers, playBackground } from '../../../tests/support/background';
import { TEST_TOKEN } from '../../../tests/support/github-client';
import { fixOriginalLook, plain, stubElementWidth } from '../../../tests/support/ui';
import { parseToken } from '@/features/auth/token-schema';
import { createTokenStore } from '@/features/auth/token-store';
import { createRepoStore } from '@/features/corpus/repo-store';
import { getDb } from '@/shared/db/db';
import { he } from '@/shared/i18n/he';
import { DashboardApp } from './DashboardApp';
import { storeHebrew } from '../../../tests/support/settings';

async function connect(): Promise<void> {
  const token = parseToken(TEST_TOKEN);
  if (!token.success) {
    throw new Error('The test token does not parse.');
  }
  await createTokenStore().saveToken(token.data);
  await createRepoStore(getDb()).putMany([
    storedRepo(1, { fullName: 'example-org/catalog' }),
    storedRepo(2, { fullName: 'example-org/atlas' }),
  ]);
}

function details() {
  return screen.findByRole('complementary', { name: he['details.label'] });
}

function cardButton(fullName: string): HTMLElement {
  const label = he['card.open'].replace('{name}', fullName);
  return screen.getByRole('button', { name: (name) => plain(name) === label });
}

function submitSidebar(value: string): void {
  const field = screen.getByRole('textbox', { name: he['saved.add.label'] });
  fireEvent.change(field, { target: { value } });
  fireEvent.submit(field);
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
  sessionStorage.clear();
  await Promise.all([getDb().repos.clear(), getDb().savedRepos.clear()]);
  vi.spyOn(fakeBrowser.runtime, 'getManifest').mockReturnValue({
    manifest_version: 3,
    name: 'Repo Organizer for GitHub',
    version: '0.1.0',
  });
  playBackground(defaultAnswers());
  await fixOriginalLook();
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('a repository saved from the popup', () => {
  it('opens with the just-saved line under a strip in the active state', async () => {
    await connect();
    window.history.replaceState(null, '', '#/repo/example-org/atlas?saved=new&at=1');
    render(<DashboardApp />);

    const pane = await details();
    expect(within(pane).getByText(he['details.justSaved'])).toBeDefined();
    const strip = pane.querySelector('[data-state="active"]');
    expect(strip?.getAttribute('data-hl')).toBe('active');
    expect(plain(strip?.textContent)).toContain(he['details.strip']);
    expect(plain(strip?.textContent)).toContain('example-org/atlas');
    expect(
      within(strip as HTMLElement).getByRole('button', { name: he['details.close'] }),
    ).toBeDefined();

    fireEvent.click(cardButton('example-org/catalog'));

    await waitFor(() => {
      expect(within(pane).queryByText(he['details.justSaved'])).toBeNull();
    });
    expect(plain(pane.querySelector('[data-state="active"]')?.textContent)).toContain(
      'example-org/catalog',
    );
  });

  // Code review M1: the mark is read once. Once the details opened, the route loses it (the visit
  // mark stays), so a reload, a restored session or Back opens them without "just saved".
  it('takes the mark off the route once the details opened, so a reload does not repeat it', async () => {
    await connect();
    window.history.replaceState(null, '', '#/repo/example-org/atlas?saved=new&at=1');
    const first = render(<DashboardApp />);
    expect(within(await details()).getByText(he['details.justSaved'])).toBeDefined();
    await waitFor(() => {
      expect(window.location.hash).toBe('#/repo/example-org/atlas?at=1');
    });
    first.unmount();

    render(<DashboardApp />);

    const pane = await details();
    expect(plain(pane.querySelector('[data-state="active"]')?.textContent)).toContain(
      'example-org/atlas',
    );
    expect(within(pane).queryByText(he['details.justSaved'])).toBeNull();
  });

  it('opens the details without the notice on Back to the route', async () => {
    await connect();
    window.history.replaceState(null, '', '#/repo/example-org/atlas?saved=new&at=1');
    render(<DashboardApp />);
    await details();
    await waitFor(() => {
      expect(window.location.hash).toBe('#/repo/example-org/atlas?at=1');
    });

    act(() => {
      window.history.pushState(null, '', '#/due');
      window.dispatchEvent(new HashChangeEvent('hashchange'));
    });
    act(() => {
      window.history.back();
    });

    await waitFor(() => {
      expect(window.location.hash).toBe('#/repo/example-org/atlas?at=1');
    });
    const pane = await details();
    expect(within(pane).queryByText(he['details.justSaved'])).toBeNull();
  });

  it('says when the library had the repository already', async () => {
    await connect();
    window.history.replaceState(null, '', '#/repo/example-org/atlas?saved=exists&at=1');
    render(<DashboardApp />);

    expect(within(await details()).getByText(he['details.inLibrary'])).toBeDefined();
  });

  // Code review L7: the notice's live region is on the page as soon as the details are, and only
  // its text changes, so a screen reader hears a notice that comes to details already open.
  it('says a notice in a live region that was there before it', async () => {
    await connect();
    window.history.replaceState(null, '', '#/repo/example-org/atlas?at=1');
    render(<DashboardApp />);
    const title = within(await details()).getByRole('heading', { level: 2 });
    const region = document.getElementById(title.getAttribute('aria-describedby') ?? '');
    expect(region?.getAttribute('role')).toBe('status');
    expect(region?.textContent).toBe('');

    act(() => {
      window.history.pushState(null, '', '#/repo/example-org/atlas?saved=exists&at=2');
      window.dispatchEvent(new HashChangeEvent('hashchange'));
    });

    await waitFor(() => {
      expect(region?.textContent).toBe(he['details.inLibrary']);
    });
    expect(region?.isConnected).toBe(true);
  });

  it('waits for a repository saved a moment ago instead of calling it missing', async () => {
    await connect();
    window.history.replaceState(null, '', '#/repo/example-org/fresh?saved=new&at=1');
    render(<DashboardApp />);

    const waiting = he['repoRoute.loading'].replace('{name}', 'example-org/fresh');
    await waitFor(() => {
      expect(screen.getAllByRole('status').map((status) => plain(status.textContent))).toContain(
        waiting,
      );
    });
    const missing = he['repoRoute.missing'].replace('{name}', 'example-org/fresh');
    expect(screen.queryByRole('heading', { name: (name) => plain(name) === missing })).toBeNull();

    await act(async () => {
      await createRepoStore(getDb()).putMany([storedRepo(3, { fullName: 'example-org/fresh' })]);
    });

    expect(within(await details()).getByText(he['details.justSaved'])).toBeDefined();
  });
});

describe('a repository saved from the sidebar', () => {
  it('opens its details at once, says it was just saved, and keeps the sidebar text', async () => {
    await connect();
    server.use(repoGraphHandler(repoGraph([repoNodeJson(7)])));
    render(<DashboardApp />);
    await screen.findByRole('textbox', { name: he['saved.add.label'] });

    submitSidebar('example-org/saved-7');

    const pane = await details();
    expect(within(pane).getByText(he['details.justSaved'])).toBeDefined();
    expect(plain(pane.querySelector('[data-state="active"]')?.textContent)).toContain(
      'example-org/saved-7',
    );
    const form = screen.getByRole('form', { name: he['saved.add.title'] });
    expect(plain(within(form).getByRole('status').textContent)).toBe(
      he['saved.add.done'].replace('{name}', 'example-org/saved-7'),
    );
  });

  // Code review M2: the details open beside a user who may be typing the next name.
  it('leaves the focus in the field when the details open on their own', async () => {
    await connect();
    render(<DashboardApp />);
    const field = await screen.findByRole('textbox', { name: he['saved.add.label'] });
    field.focus();

    submitSidebar('example-org/atlas');

    expect(within(await details()).getByText(he['details.inLibrary'])).toBeDefined();
    await act(() => Promise.resolve());
    expect(document.activeElement).toBe(field);
  });

  it('opens a repository the library had already, and says so', async () => {
    await connect();
    render(<DashboardApp />);
    await screen.findByRole('textbox', { name: he['saved.add.label'] });

    submitSidebar('example-org/atlas');

    const pane = await details();
    expect(within(pane).getByText(he['details.inLibrary'])).toBeDefined();
    expect(plain(pane.querySelector('[data-state="active"]')?.textContent)).toContain(
      'example-org/atlas',
    );
  });
});
