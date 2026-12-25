// D64 (review B): one library for both looks. The triage queue and the follow-up list stay today's
// pages in the new look, and a trip there and back, or a switch of the look, keeps the library as
// it was: the repositories are not read again (no wait for them), no sync starts, and the
// details stay open.
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { storedRepo } from '../../../../tests/fixtures/corpus';
import { defaultAnswers, playBackground } from '../../../../tests/support/background';
import {
  cardButton,
  cleanLibraryPage,
  connectAccount,
  prepareLibraryPage,
} from '../../../../tests/support/new-look-library';
import { createRepoStore } from '@/features/corpus/repo-store';
import { DashboardApp } from '@/features/dashboard-ui/DashboardApp';
import { getDb } from '@/shared/db/db';
import { he } from '@/shared/i18n/he';

beforeEach(prepareLibraryPage);

afterEach(cleanLibraryPage);

/** Opens the library in the new look on two repositories; gives the messages the page sent. */
async function openLibrary() {
  await connectAccount();
  await createRepoStore(getDb()).putMany([
    storedRepo(1, {
      fullName: 'example-org/catalog',
      htmlUrl: 'https://github.com/example-org/catalog',
    }),
    storedRepo(2, { fullName: 'example-org/atlas' }),
  ]);
  const seen = playBackground(defaultAnswers());
  render(<DashboardApp />);
  await screen.findByRole('heading', { level: 1, name: he['head.all.title'] });
  await waitFor(() => {
    expect(document.querySelectorAll('.rn-card')).toHaveLength(2);
  });
  fireEvent.click(cardButton('example-org/catalog'));
  await waitFor(() => {
    expect(details()).not.toBeNull();
  });
  return seen;
}

function details(): HTMLElement | null {
  return screen.queryByRole('complementary', { name: he['details.label'] });
}

/** How many syncs the page asked for. */
function syncStarts(seen: Awaited<ReturnType<typeof openLibrary>>): number {
  return seen.mock.calls.filter(([message]) => message.type === 'sync/start').length;
}

function go(route: string): void {
  act(() => {
    window.history.pushState(null, '', `#${route}`);
    window.dispatchEvent(new HashChangeEvent('hashchange'));
  });
}

/** The library is drawn at once, as it was: the cards in the new look, the details open. */
function expectLibraryAsItWas(): void {
  expect(document.querySelectorAll('.rn-card')).toHaveLength(2);
  expect(details()).not.toBeNull();
}

describe('one library for both looks (review B)', () => {
  it('keeps the library as it was across a trip to the triage queue and the follow-up list', async () => {
    const seen = await openLibrary();
    expect(syncStarts(seen)).toBe(1);

    go('/unsorted');
    // Today's page, with today's header, inside the new look's frame for today's pages.
    expect(document.querySelector('.rn-legacy')).not.toBeNull();
    expect(screen.getByRole('banner')).toBeTruthy();
    expect(await screen.findByRole('heading', { level: 1, name: he['triage.title'] })).toBeTruthy();
    go('/');
    expectLibraryAsItWas();

    go('/due');
    expect(screen.getByRole('banner')).toBeTruthy();
    expect(document.querySelector('.rn-legacy')).not.toBeNull();
    expect(document.querySelector('.rn-app')).toBeNull();
    go('/');
    expectLibraryAsItWas();
    expect(syncStarts(seen)).toBe(1);
  });

  it('keeps the library as it was across a switch of the look', async () => {
    const seen = await openLibrary();

    fireEvent.click(screen.getByRole('button', { name: he['look.menu.label'] }));
    fireEvent.click(screen.getByRole('menuitem', { name: /חזרה לעיצוב המקורי/u }));
    await waitFor(() => {
      expect(document.documentElement.getAttribute('data-look')).toBe('original');
    });
    // Today's screen at once, the details still open.
    expect(screen.getByRole('banner')).toBeTruthy();
    expect(details()).not.toBeNull();

    fireEvent.click(screen.getByRole('button', { name: he['look.switch.toNew'] }));
    await waitFor(() => {
      expect(document.documentElement.getAttribute('data-look')).toBe('new');
    });
    expectLibraryAsItWas();
    expect(syncStarts(seen)).toBe(1);
  });
});
