import { screen } from '@testing-library/react';
import { StrictMode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { storedRepo } from '../../../tests/fixtures/corpus';
import { renderIn } from '../../../tests/support/ui';
import { createRepoStore } from '@/features/corpus/repo-store';
import { getDb } from '@/shared/db/db';
import { en } from '@/shared/i18n/en';
import type { MessageKey } from '@/shared/i18n/en';
import type { CapturedTab } from '@/shared/messaging/protocol-library';
import { err, ok } from '@/shared/result';
import { CaptureScreen, type CaptureScreenProps } from './CaptureScreen';

// T7.17, T7.18: the capture page reads the tab once from the background (`capture/activeTab` takes
// the pending capture on its first read, so a second read would lose it), the library and the
// folder tree live from IndexedDB, and shows the form; without a tab to save it says why, and on
// `#/capture` with nothing pending it says what to do instead of naming a forbidden scheme.

const TAB: CapturedTab = {
  url: 'https://example.com/research',
  title: 'Research',
  source: 'pending',
  stripped: false,
};

function renderScreen(props: Partial<CaptureScreenProps> = {}) {
  const readTab = vi.fn(() => Promise.resolve(ok(TAB)));
  const all: CaptureScreenProps = {
    mode: 'popup',
    onOpenDashboard: vi.fn(),
    readTab,
    ...props,
  };
  renderIn(
    'en',
    <StrictMode>
      <CaptureScreen {...all} />
    </StrictMode>,
  );
  return { readTab: all.readTab ?? readTab };
}

function failing(key: MessageKey) {
  return vi.fn(() => Promise.resolve(err(key)));
}

beforeEach(async () => {
  await Promise.all([getDb().repos.clear(), getDb().folders.clear(), getDb().links.clear()]);
  await createRepoStore(getDb()).putMany([storedRepo(1, { fullName: 'example-org/atlas' })]);
});

describe('CaptureScreen', () => {
  it('reads the tab once and shows the form with the library', async () => {
    const { readTab } = renderScreen();

    expect(await screen.findByText(TAB.url)).toBeTruthy();
    expect(await screen.findByRole('checkbox', { name: 'example-org/atlas' })).toBeTruthy();
    expect(readTab).toHaveBeenCalledOnce();
  });

  // Code review P-M2: `#/capture` always needs the whole library, so it reads it while the tab
  // comes, as it did before the popup read only what a page needs.
  it('reads the library at once on #/capture, while the tab comes', async () => {
    const readAll = vi.spyOn(getDb().repos, 'toArray');
    renderScreen({ mode: 'page', readTab: () => new Promise<never>(() => undefined) });

    await vi.waitFor(() => {
      expect(readAll).toHaveBeenCalled();
    });
    expect(screen.getByText(en['capture.loading'])).toBeTruthy();
  });

  it('says why the active tab cannot be saved in the popup', async () => {
    renderScreen({ readTab: failing('errors.capture.scheme') });

    expect((await screen.findByRole('alert')).textContent).toBe(en['errors.capture.scheme']);
  });

  // Try-out 2026-11-08: on chrome://extensions the browser hides the tab's URL (activeTab grants
  // nothing there), and the popup said in red that no tab was open. It says calmly that this page
  // cannot be saved; a real error stays an alert. The dashboard is the popup head's action, so the
  // screen adds no second "Open dashboard" (round 1 report).
  it('says calmly that a page without a readable URL cannot be saved, with no second action', async () => {
    renderScreen({ readTab: failing('errors.capture.noTab') });

    const notice = await screen.findByText(en['capture.unsavable']);
    expect(notice.className).toContain('text-ink2');
    expect(notice.className).not.toContain('text-danger');
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.queryByRole('button', { name: en['capture.openDashboard'] })).toBeNull();
  });

  it('keeps "nothing pending" on #/capture when no tab can be read', async () => {
    renderScreen({ mode: 'page', readTab: failing('errors.capture.noTab') });

    expect(await screen.findByText(en['capture.nothing'])).toBeTruthy();
    expect(screen.queryByText(en['capture.unsavable'])).toBeNull();
  });

  it('says what to do when #/capture has nothing pending (T7.18)', async () => {
    renderScreen({ mode: 'page', readTab: failing('errors.capture.scheme') });

    expect(await screen.findByText(en['capture.nothing'])).toBeTruthy();
  });

  it('says the library is empty before GitHub is connected', async () => {
    await getDb().repos.clear();
    renderScreen();

    expect(await screen.findByText(en['capture.emptyLibrary'])).toBeTruthy();
  });
});
