import { fireEvent, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import { storedRepo } from '../../../tests/fixtures/corpus';
import { playBackground } from '../../../tests/support/background';
import { renderIn } from '../../../tests/support/ui';
import { createRepoStore } from '@/features/corpus/repo-store';
import { createUserStores } from '@/features/dashboard-ui/user-stores';
import { getDb } from '@/shared/db/db';
import { en } from '@/shared/i18n/en';
import type { CapturedTab } from '@/shared/messaging/protocol-library';
import { CapturePage } from './CapturePage';

// T7.18 (D40, PRD 3.1): the dashboard route `#/capture`, where the context menu's capture leads.
// It reads the pending capture from the background and shows the form. After a save that every
// destination took, the page finishes on its own (its tab closes); after a save that one refused,
// "Open in dashboard" stays in this tab and moves to the route of the one repository saved to, or
// to the library when the link went to several.

const DRIVE = 'https://docs.google.com/document/d/abc/edit';
const TAB: CapturedTab = { url: DRIVE, title: 'Research', source: 'pending', stripped: false };

function renderPage(onDone?: () => void) {
  const onNavigate = vi.fn();
  renderIn(
    'en',
    <CapturePage onNavigate={onNavigate} {...(onDone === undefined ? {} : { onDone })} />,
  );
  return onNavigate;
}

async function saveTo(...names: readonly string[]): Promise<void> {
  for (const name of names) {
    fireEvent.click(await screen.findByRole('checkbox', { name }));
  }
  fireEvent.click(screen.getByRole('button', { name: en['capture.save'] }));
}

beforeEach(async () => {
  const db = getDb();
  await Promise.all([db.repos.clear(), db.folders.clear(), db.links.clear()]);
  await createRepoStore(db).putMany([
    storedRepo(1, { fullName: 'example-org/atlas' }),
    storedRepo(2, { fullName: 'example-org/beacon' }),
    storedRepo(3, { fullName: 'example-org/compass' }),
  ]);
  // atlas has the link already, so it refuses it again (D39).
  await createUserStores(db).links.add({ repoId: 1 }, { url: DRIVE });
  playBackground((message) =>
    message.type === 'capture/activeTab' ? TAB : 'errors.messaging.unsupported',
  );
});

describe('CapturePage', () => {
  it('opens the route of the one repository that took the link', async () => {
    const onNavigate = renderPage(vi.fn());
    expect(screen.getByRole('heading', { level: 1, name: en['capture.dialog'] })).toBeTruthy();
    await saveTo('example-org/atlas', 'example-org/beacon');

    fireEvent.click(await screen.findByRole('button', { name: en['capture.openInDashboard'] }));

    expect(onNavigate).toHaveBeenCalledWith('/repo/example-org/beacon');
  });

  it('opens the library when the link went to several repositories', async () => {
    const onNavigate = renderPage(vi.fn());
    await saveTo('example-org/atlas', 'example-org/beacon', 'example-org/compass');

    fireEvent.click(await screen.findByRole('button', { name: en['capture.openInDashboard'] }));

    expect(onNavigate).toHaveBeenCalledWith('/');
  });

  it('closes its own tab after a save that every destination took', async () => {
    const tab = await fakeBrowser.tabs.create({ url: 'chrome-extension://id/dashboard.html' });
    // The promise form of getCurrent (the spy's type takes the callback overload, so `never`).
    vi.spyOn(fakeBrowser.tabs, 'getCurrent').mockResolvedValue(tab as never);
    const remove = vi.spyOn(fakeBrowser.tabs, 'remove').mockResolvedValue(undefined);
    renderPage();
    await saveTo('example-org/beacon');

    expect(await screen.findByText(en['capture.closing'])).toBeTruthy();
    await vi.waitFor(
      () => {
        expect(remove).toHaveBeenCalledWith(tab.id);
      },
      { timeout: 3000 },
    );
  });

  // UI review L6: a dashboard tab that was moved here goes back to its route instead of closing,
  // so it says that, not "This tab closes now."
  it('says it goes back, not that it closes, in a tab with history', async () => {
    const back = vi.spyOn(window.history, 'back').mockImplementation(() => undefined);
    window.history.pushState(null, '', '#/capture?at=1');
    renderPage();
    await saveTo('example-org/beacon');

    expect(await screen.findByText(en['capture.goingBack'])).toBeTruthy();
    expect(screen.queryByText(en['capture.closing'])).toBeNull();
    await vi.waitFor(
      () => {
        expect(back).toHaveBeenCalledOnce();
      },
      { timeout: 3000 },
    );
  });
});
