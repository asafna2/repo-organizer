// D64 (reviews G, W, AB): under 1100px the details and the route's notice are a modal over the
// library: the sidebar and the panel are inert under a backdrop. Escape, the backdrop and the
// notice's own button close it, the notice by leaving its route; nothing stays inert, and the
// focus goes back to the grid's card in the tab order. Ctrl K closes the modal before it focuses
// the search, which is inert until then. jsdom has no inert: a part under it takes no focus here,
// as in a browser.
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { storedRepo } from '../../../../tests/fixtures/corpus';
import {
  cardButton,
  cleanLibraryPage,
  connectAccount,
  openNewLibrary,
  prepareLibraryPage,
} from '../../../../tests/support/new-look-library';
import { plain } from '../../../../tests/support/ui';
import { createRepoStore } from '@/features/corpus/repo-store';
import { getDb } from '@/shared/db/db';
import { he } from '@/shared/i18n/he';
import { SHEET_ROOM_QUERY } from './use-narrow-window';

const MISSING = '#/repo/nobody/absent';

async function openLibrary(): Promise<void> {
  await connectAccount();
  await createRepoStore(getDb()).putMany([
    storedRepo(1, { fullName: 'example-org/catalog' }),
    storedRepo(2, { fullName: 'example-org/atlas' }),
  ]);
  await openNewLibrary(2);
}

function narrowWindow(): void {
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: query === SHEET_ROOM_QUERY,
    media: query,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }));
}

function inertAwareFocus(): void {
  // eslint-disable-next-line @typescript-eslint/unbound-method -- called with its element below.
  const focus = HTMLElement.prototype.focus;
  vi.spyOn(HTMLElement.prototype, 'focus').mockImplementation(function inertAware(
    this: HTMLElement,
    options?: FocusOptions,
  ) {
    if (this.closest('[inert]') === null) {
      focus.call(this, options);
    }
  });
}

function goTo(hash: string): void {
  act(() => {
    window.history.pushState(null, '', hash);
    window.dispatchEvent(new HashChangeEvent('hashchange'));
  });
}

function notice(): HTMLElement | null {
  return screen.queryByRole('heading', {
    name: (name) =>
      plain(name) === plain(he['repoRoute.missing'].replace('{name}', 'nobody/absent')),
  });
}

function tabStop(): Element | null {
  return document.querySelector('[data-nav-index][tabindex="0"]');
}

/** The route left for the library, nothing inert, no backdrop, the focus on the grid's card. */
async function expectClosed(): Promise<void> {
  await waitFor(() => {
    expect(notice()).toBeNull();
  });
  expect(window.location.hash).toBe('#/');
  expect(document.querySelectorAll('[inert]')).toHaveLength(0);
  expect(document.querySelector('.rn-sheet-backdrop')).toBeNull();
  expect(document.activeElement).not.toBeNull();
  expect(document.activeElement).toBe(tabStop());
}

beforeEach(prepareLibraryPage);

afterEach(cleanLibraryPage);

describe('the details and the route notice as a modal (reviews G, W, AB)', () => {
  it('makes the details a modal on a narrow window, no card under it in reach (review G)', async () => {
    narrowWindow();
    inertAwareFocus();
    await openLibrary();
    fireEvent.click(cardButton('example-org/catalog'));
    const sheet = await screen.findByRole('complementary', { name: he['details.label'] });

    // The library behind is out of reach and under a backdrop; the sheet keeps the focus.
    expect(document.querySelector('main.rn-main')?.hasAttribute('inert')).toBe(true);
    expect(document.querySelector('.rn-side')?.hasAttribute('inert')).toBe(true);
    expect(sheet.hasAttribute('inert')).toBe(false);
    const backdrop = document.querySelector('.rn-sheet-backdrop');
    expect(backdrop?.getAttribute('aria-hidden')).toBe('true');

    fireEvent.keyDown(sheet, { key: 'Escape' });
    await waitFor(() => {
      expect(document.activeElement).toBe(cardButton('example-org/catalog'));
    });
    expect(document.querySelector('main.rn-main')?.hasAttribute('inert')).toBe(false);
    expect(document.querySelector('.rn-sheet-backdrop')).toBeNull();

    // A press on the backdrop closes the details too, the focus back on the card.
    fireEvent.click(cardButton('example-org/catalog'));
    await screen.findByRole('complementary', { name: he['details.label'] });
    fireEvent.click(document.querySelector('.rn-sheet-backdrop') ?? document.body);
    await waitFor(() => {
      expect(screen.queryByRole('complementary', { name: he['details.label'] })).toBeNull();
    });
    expect(document.querySelectorAll('[inert]')).toHaveLength(0);
    expect(document.activeElement).toBe(cardButton('example-org/catalog'));
  });

  it('closes the notice of a route the library lacks with Escape and the backdrop (review W)', async () => {
    narrowWindow();
    inertAwareFocus();
    window.history.replaceState(null, '', MISSING);
    await openLibrary();

    // The notice is the modal, and its close button takes the focus.
    await waitFor(() => {
      expect(notice()).not.toBeNull();
    });
    expect(document.querySelector('main.rn-main')?.hasAttribute('inert')).toBe(true);
    const close = screen.getByRole('button', { name: he['look.dialog.close'] });
    expect(document.activeElement).toBe(close);
    fireEvent.keyDown(close, { key: 'Escape' });
    await expectClosed();

    // Escape with the focus nowhere in particular, then a press on the backdrop.
    goTo(MISSING);
    await waitFor(() => {
      expect(notice()).not.toBeNull();
    });
    act(() => {
      (document.activeElement as HTMLElement | null)?.blur();
    });
    fireEvent.keyDown(document.body, { key: 'Escape' });
    await expectClosed();

    goTo(MISSING);
    await waitFor(() => {
      expect(document.querySelector('.rn-sheet-backdrop')).not.toBeNull();
    });
    fireEvent.click(document.querySelector('.rn-sheet-backdrop') ?? document.body);
    await expectClosed();
  });

  it('closes the notice beside the grid on a wide window too, with its button', async () => {
    window.history.replaceState(null, '', MISSING);
    await openLibrary();
    await waitFor(() => {
      expect(notice()).not.toBeNull();
    });
    expect(document.querySelectorAll('[inert]')).toHaveLength(0);
    const sheet = notice()?.closest('.rn-sheet');
    expect(sheet).not.toBeNull();

    fireEvent.click(
      within(sheet as HTMLElement).getByRole('button', { name: he['look.dialog.close'] }),
    );

    await expectClosed();
  });

  it('closes the modal first on Ctrl K, then puts the focus on the search (review AB)', async () => {
    narrowWindow();
    inertAwareFocus();
    await openLibrary();
    fireEvent.click(cardButton('example-org/atlas'));
    await screen.findByRole('complementary', { name: he['details.label'] });
    expect(document.querySelector('.rn-side')?.hasAttribute('inert')).toBe(true);

    fireEvent.keyDown(window, { key: 'k', code: 'KeyK', ctrlKey: true });

    expect(screen.queryByRole('complementary', { name: he['details.label'] })).toBeNull();
    expect(document.querySelectorAll('[inert]')).toHaveLength(0);
    expect(document.activeElement).toBe(
      screen.getByRole('searchbox', { name: he['search.label'] }),
    );
  });
});
