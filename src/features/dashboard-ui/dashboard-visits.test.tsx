// Code review M5: the context menu and "Edit in dashboard" move an open dashboard tab to their route
// with a fresh visit mark (`?at=<now>`). The mark makes a new hash, so the tab reads its route
// again even when it already shows it: a second capture shows the second tab, and a repository
// whose details were closed opens them again. A hash without a new mark (a filter typed on that
// route) leaves the closed details closed.
import { act, fireEvent, render, screen } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import { storedRepo } from '../../../tests/fixtures/corpus';
import { TEST_API } from '../../../tests/msw/handlers/github-rest';
import { server } from '../../../tests/msw/server';
import { defaultAnswers, playBackground } from '../../../tests/support/background';
import { TEST_TOKEN } from '../../../tests/support/github-client';
import { fixOriginalLook, stubElementWidth } from '../../../tests/support/ui';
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

/** What `tabs.update` does to an open dashboard tab: a fragment navigation, with a hashchange. */
function moveTo(hash: string): void {
  act(() => {
    window.history.pushState(null, '', hash);
    window.dispatchEvent(new HashChangeEvent('hashchange'));
  });
}

function details() {
  return screen.queryByRole('complementary', { name: he['details.label'] });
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
  await getDb().repos.clear();
  vi.spyOn(fakeBrowser.runtime, 'getManifest').mockReturnValue({
    manifest_version: 3,
    name: 'Repo Organizer for GitHub',
    version: '0.1.0',
  });
  await fixOriginalLook();
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('a fresh visit of a dashboard route', () => {
  it('reads the pending capture again when #/capture opens with a new mark', async () => {
    await connect();
    window.history.replaceState(null, '', '#/capture?at=1');
    const tabs = ['https://example.com/first', 'https://example.com/second'];
    let reads = 0;
    const answers = defaultAnswers();
    playBackground((message) => {
      if (message.type !== 'capture/activeTab') {
        return answers(message);
      }
      reads += 1;
      return { url: tabs[reads - 1], title: 'Research', source: 'pending', stripped: false };
    });
    render(<DashboardApp />);
    expect(await screen.findByText(tabs[0] ?? '')).toBeDefined();

    moveTo('#/capture?at=2');

    expect(await screen.findByText(tabs[1] ?? '')).toBeDefined();
    expect(screen.queryByText(tabs[0] ?? '')).toBeNull();
    expect(reads).toBe(2);
  });

  // Code review M-A: Back and Forward between two marks of one route are no new visit.
  it('keeps the closed details closed on Back and Forward between two marks', async () => {
    await connect();
    window.history.replaceState(null, '', '#/repo/example-org/atlas?at=1');
    playBackground(defaultAnswers());
    render(<DashboardApp />);
    const close = () => {
      fireEvent.click(screen.getByRole('button', { name: he['details.close'] }));
    };
    expect(await screen.findByRole('complementary', { name: he['details.label'] })).toBeDefined();
    close();
    moveTo('#/repo/example-org/atlas?at=2');
    expect(await screen.findByRole('complementary', { name: he['details.label'] })).toBeDefined();
    close();

    moveTo('#/repo/example-org/atlas?at=1');
    await act(() => Promise.resolve());
    expect(details()).toBeNull();
    moveTo('#/repo/example-org/atlas?at=2');
    await act(() => Promise.resolve());
    expect(details()).toBeNull();
  });

  // Code review M-B: a saved second capture goes back to the first one's mark, which this tab
  // read already, so nothing is read a third time and the library takes the history entry.
  it('reads no capture again on Back to an earlier mark, and shows the library', async () => {
    await connect();
    window.history.replaceState(null, '', '#/capture?at=1');
    const tabs = ['https://example.com/first', 'https://example.com/second'];
    let reads = 0;
    const answers = defaultAnswers();
    playBackground((message) => {
      if (message.type !== 'capture/activeTab') {
        return answers(message);
      }
      reads += 1;
      return { url: tabs[reads - 1], title: 'Research', source: 'pending', stripped: false };
    });
    render(<DashboardApp />);
    expect(await screen.findByText(tabs[0] ?? '')).toBeDefined();
    moveTo('#/capture?at=2');
    expect(await screen.findByText(tabs[1] ?? '')).toBeDefined();

    moveTo('#/capture?at=1');

    expect(
      await screen.findByRole('heading', { level: 1, name: he['head.all.title'] }),
    ).toBeDefined();
    expect(reads).toBe(2);
    expect(window.location.hash).toBe('#/');
  });

  it('opens the closed details of #/repo/... again for a new mark, not for a filter', async () => {
    await connect();
    window.history.replaceState(null, '', '#/repo/example-org/atlas?at=1');
    playBackground(defaultAnswers());
    render(<DashboardApp />);
    expect(await screen.findByRole('complementary', { name: he['details.label'] })).toBeDefined();

    fireEvent.click(screen.getByRole('button', { name: he['details.close'] }));
    expect(details()).toBeNull();
    moveTo('#/repo/example-org/atlas?q=atlas');
    await act(() => Promise.resolve());
    expect(details()).toBeNull();

    moveTo('#/repo/example-org/atlas?at=2');

    expect(await screen.findByRole('complementary', { name: he['details.label'] })).toBeDefined();
  });

  // Code review L5: a clock set backwards gives a new "Edit in dashboard" a smaller mark; it was
  // never seen on the route, so it opens the details all the same.
  it('opens the details again for a new mark smaller than one seen before', async () => {
    await connect();
    window.history.replaceState(null, '', '#/repo/example-org/atlas?at=50');
    playBackground(defaultAnswers());
    render(<DashboardApp />);
    expect(await screen.findByRole('complementary', { name: he['details.label'] })).toBeDefined();
    fireEvent.click(screen.getByRole('button', { name: he['details.close'] }));
    expect(details()).toBeNull();

    moveTo('#/repo/example-org/atlas?at=7');

    expect(await screen.findByRole('complementary', { name: he['details.label'] })).toBeDefined();
  });
});
