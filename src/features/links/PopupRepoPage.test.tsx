import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import { storedRepo } from '../../../tests/fixtures/corpus';
import { playBackground, type SeenMessage } from '../../../tests/support/background';
import { plain } from '../../../tests/support/ui';
import { createRepoStore } from '@/features/corpus/repo-store';
import { getDb } from '@/shared/db/db';
import { he } from '@/shared/i18n/he';
import type { MessageResponse } from '@/shared/messaging/protocol';
import type { CapturedTab, QuickSaveAnswer } from '@/shared/messaging/protocol-library';
import { ok } from '@/shared/result';
import { PopupApp } from './PopupApp';
import type { PeekCapturedTab, ReadCapturedTab } from './use-captured-tab';
import { storeHebrew } from '../../../tests/support/settings';

// Try-out 2026-11-12 (D58): on a repository page the popup leads with that repository: one click
// saves it in the library (no question about a destination), then the dashboard opens at its
// details and the popup closes; one already in the library offers "Edit" there instead. Saving
// the page as a link stays one click away, folded, and does not pick the page's own repository.
// Code review M3: the save runs in the background (`saved/quickSave`), which outlives the popup
// and opens the dashboard itself; the popup only asks, closes on a save, and says why not.

function tabAt(url: string): CapturedTab {
  return { url, title: 'A repository', source: 'tab', stripped: false };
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

/** The popup with its tab read by `readTab`, and the answer that came before it by `peekTab`. */
function renderPopupWith(readTab: ReadCapturedTab, peekTab: PeekCapturedTab) {
  render(
    <PopupApp
      readTab={readTab}
      peekTab={peekTab}
      openDashboard={vi.fn(() => Promise.resolve())}
      close={vi.fn()}
    />,
  );
}

/** A tab whose answer comes only on `land()`, as with a stopped service worker. */
function later(tab: CapturedTab) {
  let land: () => void = () => undefined;
  const answer = new Promise<MessageResponse<CapturedTab>>((resolve) => {
    land = () => {
      resolve(ok(tab));
    };
  });
  return {
    read: () => answer,
    land: () => {
      act(() => {
        land();
      });
    },
  };
}

/** The background answers `saved/quickSave` with `answer` (data, or an error key). */
function answerQuickSave(answer: QuickSaveAnswer | `errors.${string}`) {
  return playBackground((message: SeenMessage) =>
    message.type === 'saved/quickSave' ? answer : {},
  );
}

const repoSection = () => screen.findByRole('region', { name: he['popup.repo.title'] });

async function clickSave() {
  const section = await repoSection();
  fireEvent.click(within(section).getByRole('button', { name: he['popup.repo.save'] }));
  return section;
}

beforeEach(async () => {
  fakeBrowser.reset();
  await storeHebrew();
  const db = getDb();
  await Promise.all([db.repos.clear(), db.savedRepos.clear(), db.folders.clear()]);
  await createRepoStore(db).putMany([storedRepo(1, { fullName: 'example-org/atlas' })]);
  document.head.replaceChildren(document.createElement('title'));
});

describe('the popup on a repository page', () => {
  it('asks the background to save a repository in one click, then closes', async () => {
    const seen = answerQuickSave({ status: 'saved', repoId: 7, fullName: 'example-org/saved-7' });
    const { openDashboard, close } = renderPopup('https://github.com/example-org/saved-7/pulls');

    const section = await repoSection();
    expect(plain(section.textContent)).toContain('example-org/saved-7');
    expect(within(section).getByRole('status').textContent).toBe(he['popup.repo.notInLibrary']);
    await clickSave();

    await waitFor(() => {
      expect(close).toHaveBeenCalledOnce();
    });
    expect(seen).toHaveBeenCalledWith({
      type: 'saved/quickSave',
      payload: { fullName: 'example-org/saved-7' },
    });
    // The background opens the dashboard: the popup may be gone by then.
    expect(openDashboard).not.toHaveBeenCalled();
    expect(within(section).getByRole('status').textContent).toBe(he['popup.repo.opening']);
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
    // Code review L7: the toggle names the part it unfolded.
    const controlled = document.getElementById(toggle.getAttribute('aria-controls') ?? '');
    expect(controlled?.contains(atlas)).toBe(true);
  });

  // Code review P-L7: the library is read once the form unfolds; meanwhile the toggle already names
  // the part it unfolded, which says politely that it is being read.
  it('names the part it unfolds at once, which says the library is being read', async () => {
    renderPopup('https://github.com/example-org/atlas');
    await repoSection();
    const toggle = screen.getByRole('button', { name: he['popup.repo.linkToggle'] });

    fireEvent.click(toggle);

    const controlled = document.getElementById(toggle.getAttribute('aria-controls') ?? '');
    if (controlled === null) {
      throw new Error('The toggle names no part.');
    }
    expect(within(controlled).getByRole('status').textContent).toBe(he['capture.loading']);
    expect(await within(controlled).findByRole('checkbox', { name: 'example-org/atlas' })).toBe(
      screen.getByRole('checkbox', { name: 'example-org/atlas' }),
    );
    expect(document.getElementById(toggle.getAttribute('aria-controls') ?? '')).toBe(controlled);
  });

  // Perf (2026-11-12, the user's report of a slow popup): on a repository page the popup reads
  // that repository alone; the whole library, for the link form's destinations, only on unfolding.
  // The tab's answer had come before the popup drew (the usual case): it starts from it.
  it('reads only its repository, and the whole library once the link form unfolds', async () => {
    const readAll = vi.spyOn(getDb().repos, 'toArray');
    const answer = ok(tabAt('https://github.com/example-org/atlas'));
    renderPopupWith(
      () => Promise.resolve(answer),
      () => answer,
    );
    const section = await repoSection();
    expect(within(section).getByText(he['popup.repo.inLibrary'])).toBeDefined();
    await act(() => new Promise((resolve) => setTimeout(resolve, 30)));
    expect(readAll).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: he['popup.repo.linkToggle'] }));

    expect(await screen.findByRole('checkbox', { name: 'example-org/atlas' })).toBeDefined();
    expect(readAll).toHaveBeenCalled();
  });

  it('draws the page at once from a tab answer that came before it', async () => {
    const answer = ok(tabAt('https://github.com/example-org/atlas'));
    renderPopupWith(
      () => new Promise<never>(() => undefined),
      () => answer,
    );

    expect(await repoSection()).toBeDefined();
    expect(screen.queryByText(he['capture.loading'])).toBeNull();
  });

  // Code review P-M2: with a stopped service worker the tab's answer comes late; a page that is
  // not a repository's then needs the whole library, so it is read meanwhile, not after.
  it('reads the library while the tab is still coming, so another page waits for one', async () => {
    const readAll = vi.spyOn(getDb().repos, 'toArray');
    const tab = later(tabAt('https://example.com/an-article'));
    renderPopupWith(tab.read, () => undefined);

    await waitFor(() => {
      expect(readAll).toHaveBeenCalled();
    });
    expect(screen.queryByRole('button', { name: he['capture.save'] })).toBeNull();
    tab.land();

    expect(await screen.findByRole('button', { name: he['capture.save'] })).toBeDefined();
  });

  it('stops reading the library once a late answer names a repository page', async () => {
    const readAll = vi.spyOn(getDb().repos, 'toArray');
    const tab = later(tabAt('https://github.com/example-org/atlas'));
    renderPopupWith(tab.read, () => undefined);
    await waitFor(() => {
      expect(readAll).toHaveBeenCalled();
    });

    tab.land();
    await repoSection();
    const reads = readAll.mock.calls.length;
    await act(async () => {
      await createRepoStore(getDb()).putMany([storedRepo(2, { fullName: 'example-org/beacon' })]);
      await new Promise((resolve) => setTimeout(resolve, 50));
    });

    expect(readAll.mock.calls.length).toBe(reads);
  });

  // Measured on a release build: a repository page whose late answer lands while that read runs
  // waits for it (10,000 repositories: 83 to 188 ms). The usual late answer (a service worker that
  // starts as the popup loads) lands soon after the popup drew: within a grace, nothing is read.
  it('reads no library for a repository page whose late answer comes within a grace', async () => {
    const readAll = vi.spyOn(getDb().repos, 'toArray');
    const tab = later(tabAt('https://github.com/example-org/atlas'));
    renderPopupWith(tab.read, () => undefined);
    await act(() => new Promise((resolve) => setTimeout(resolve, 30)));

    tab.land();
    await repoSection();
    await act(() => new Promise((resolve) => setTimeout(resolve, 150)));

    expect(readAll).not.toHaveBeenCalled();
  });

  it('says to connect a token first, and opens the token settings', async () => {
    answerQuickSave({
      status: 'failed',
      failure: { kind: 'token', messageKey: 'errors.saved.noToken' },
    });
    const { openDashboard, close } = renderPopup('https://github.com/example-org/saved-7');
    const section = await clickSave();

    expect(plain((await within(section).findByRole('alert')).textContent)).toBe(
      he['errors.saved.noToken'],
    );
    fireEvent.click(within(section).getByRole('button', { name: he['popup.repo.tokenSettings'] }));
    await waitFor(() => {
      expect(close).toHaveBeenCalledOnce();
    });
    expect(openDashboard).toHaveBeenCalledExactlyOnceWith('#/onboarding/token');
  });

  it('says what went wrong, with the time it needs, and stays open', async () => {
    answerQuickSave({
      status: 'failed',
      failure: {
        kind: 'other',
        messageKey: 'errors.saved.rateLimit',
        retryAt: Date.parse('2026-11-12T11:30:00Z'),
      },
    });
    const { close } = renderPopup('https://github.com/example-org/saved-7');
    const section = await clickSave();

    const alert = plain((await within(section).findByRole('alert')).textContent);
    expect(alert).toContain(he['errors.saved.rateLimit'].split('{time}')[0] ?? '');
    expect(alert).not.toContain('{time}');
    expect(close).not.toHaveBeenCalled();
    expect(
      within(section).queryByRole('button', { name: he['popup.repo.tokenSettings'] }),
    ).toBeNull();
  });

  it('says so when the background does not answer', async () => {
    answerQuickSave('errors.messaging.unavailable');
    const { close } = renderPopup('https://github.com/example-org/saved-7');
    const section = await clickSave();

    expect(plain((await within(section).findByRole('alert')).textContent)).toBe(
      he['errors.messaging.unavailable'],
    );
    expect(close).not.toHaveBeenCalled();
  });

  it('offers the quick save with an empty library too', async () => {
    await getDb().repos.clear();
    renderPopup('https://github.com/example-org/saved-7');

    expect(await repoSection()).toBeDefined();
    fireEvent.click(screen.getByRole('button', { name: he['popup.repo.linkToggle'] }));
    expect(await screen.findByText(he['capture.emptyLibrary'])).toBeDefined();
  });

  // Code review L3: a capture left by the context menu is a link the user right-clicked, not the
  // page: its repository is "the linked repo", with the same one-click save.
  it('calls the repository of a right-clicked link the linked repo', async () => {
    const pending: CapturedTab = {
      ...tabAt('https://github.com/example-org/saved-7'),
      source: 'pending',
    };
    render(
      <PopupApp
        readTab={() => Promise.resolve(ok(pending))}
        openDashboard={vi.fn(() => Promise.resolve())}
        close={vi.fn()}
      />,
    );

    const section = await screen.findByRole('region', { name: he['popup.repo.titleLinked'] });
    expect(within(section).getByRole('button', { name: he['popup.repo.save'] })).toBeDefined();
    // The user's feedback (2026-11-12): the state says it in full, about the linked repo.
    expect(within(section).getByRole('status').textContent).toBe(
      he['popup.repo.notInLibraryLinked'],
    );
    expect(screen.queryByRole('region', { name: he['popup.repo.title'] })).toBeNull();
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
