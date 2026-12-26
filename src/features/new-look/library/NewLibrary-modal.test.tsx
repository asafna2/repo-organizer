// D64 (reviews G, W, AB): under 1100px the details and the route's notice are a modal over the
// library: the sidebar and the panel are inert under a backdrop. Escape, the backdrop and the
// notice's own button close it, the notice by leaving its route; nothing stays inert, and the
// focus goes back to the grid's card in the tab order. Ctrl K closes the modal before it focuses
// the search, which is inert until then. jsdom has no inert: a part under it takes no focus here,
// as in a browser. Third round: the keys of "Save a repo" stay its own over the modal (AF), a focus
// inside the notice stays as the window narrows (AG) and anywhere as it widens (AH), and a notice
// closed while it saved opens nothing (AI).
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { storedRepo } from '../../../../tests/fixtures/corpus';
import { repoGraph, repoNodeJson } from '../../../../tests/fixtures/repo-nodes';
import { answerFromGraph, graphqlHandler } from '../../../../tests/msw/handlers/github-graphql';
import { server } from '../../../../tests/msw/server';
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

/** A window narrow or wide, as matchMedia says; the function it returns turns it, as a zoom does. */
function windowOf(narrow: boolean): (next: boolean) => void {
  const state = { current: narrow };
  const add = vi.fn<(type: string, listener: () => void) => void>();
  const remove = vi.fn<(type: string, listener: () => void) => void>();
  vi.stubGlobal('matchMedia', (query: string) => ({
    get matches() {
      return state.current && query === SHEET_ROOM_QUERY;
    },
    media: query,
    addEventListener: add,
    removeEventListener: remove,
  }));
  return (next) => {
    state.current = next;
    const gone = new Set(remove.mock.calls.map(([, listener]) => listener));
    act(() => {
      add.mock.calls.forEach(([, listener]) => {
        if (!gone.has(listener)) {
          listener();
        }
      });
    });
  };
}

function narrowWindow(): void {
  windowOf(true);
}

/**
 * Lets React run the effects of a drawing a promise brought, as a browser does at once: waitFor
 * can end before them, and the page's key listeners come with them.
 */
async function settle(): Promise<void> {
  await act(
    () =>
      new Promise<void>((resolve) => {
        setTimeout(resolve, 20);
      }),
  );
}

/** jsdom has no modal dialogs: this one only opens. */
function stubShowModal(): void {
  // eslint-disable-next-line functional/immutable-data -- jsdom lacks the method the page calls.
  Object.defineProperty(HTMLDialogElement.prototype, 'showModal', {
    configurable: true,
    value(this: HTMLDialogElement) {
      this.setAttribute('open', '');
    },
  });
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

function notice(fullName = 'nobody/absent'): HTMLElement | null {
  return screen.queryByRole('heading', {
    name: (name) => plain(name) === plain(he['repoRoute.missing'].replace('{name}', fullName)),
  });
}

function details(): HTMLElement | null {
  return screen.queryByRole('complementary', { name: he['details.label'] });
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

  it('leaves the keys of "Save a repo" to its dialog over the details it opened (review AF)', async () => {
    narrowWindow();
    inertAwareFocus();
    stubShowModal();
    await openLibrary();
    fireEvent.click(screen.getByRole('button', { name: he['look.bar.add'] }));
    const dialog = document.querySelector('dialog');
    const field = within(dialog ?? document.body).getByRole('textbox', {
      name: he['saved.add.label'],
    });
    field.focus();
    fireEvent.change(field, { target: { value: 'example-org/atlas' } });
    fireEvent.submit(field);

    // The details open behind the dialog as the modal, and the dialog keeps the focus.
    await waitFor(() => {
      expect(details()).not.toBeNull();
    });
    await settle();
    expect(document.querySelector('main.rn-main')?.hasAttribute('inert')).toBe(true);
    expect(dialog?.hasAttribute('open')).toBe(true);
    expect(document.activeElement).toBe(field);

    // Its Escape and Ctrl K go untaken, to the dialog: the details stay, the search stays put.
    expect(fireEvent.keyDown(field, { key: 'Escape' })).toBe(true);
    expect(fireEvent.keyDown(field, { key: 'k', code: 'KeyK', ctrlKey: true })).toBe(true);
    act(() => {
      field.blur();
    });
    expect(fireEvent.keyDown(document.body, { key: 'Escape' })).toBe(true);
    expect(details()).not.toBeNull();
    expect(document.activeElement).toBe(document.body);

    // Once the dialog is closed, Escape closes the details again.
    act(() => {
      dialog?.removeAttribute('open');
    });
    expect(fireEvent.keyDown(document.body, { key: 'Escape' })).toBe(false);
    await waitFor(() => {
      expect(details()).toBeNull();
    });
  });

  it('keeps a focus inside the notice as the window turns narrow (review AG)', async () => {
    const turn = windowOf(false);
    inertAwareFocus();
    window.history.replaceState(null, '', MISSING);
    await openLibrary();
    await waitFor(() => {
      expect(notice()).not.toBeNull();
    });
    const save = screen.getByRole('button', { name: he['repoRoute.save'] });
    save.focus();

    turn(true);

    expect(document.querySelector('main.rn-main')?.hasAttribute('inert')).toBe(true);
    expect(document.activeElement).toBe(save);

    // A focus outside it, on the grid, goes to its close button.
    turn(false);
    (tabStop() as HTMLElement | null)?.focus();
    expect(document.activeElement).toBe(tabStop());
    turn(true);
    expect(document.activeElement).toBe(
      screen.getByRole('button', { name: he['look.dialog.close'] }),
    );
  });

  it('leaves the focus where it is as the window widens under the details (review AH)', async () => {
    const turn = windowOf(true);
    inertAwareFocus();
    await openLibrary();
    fireEvent.click(cardButton('example-org/catalog'));
    await waitFor(() => {
      expect(details()).not.toBeNull();
    });
    // A press on the sheet's text leaves the focus on the page's body.
    act(() => {
      (document.activeElement as HTMLElement | null)?.blur();
    });

    turn(false);

    expect(document.querySelectorAll('[inert]')).toHaveLength(0);
    expect(details()).not.toBeNull();
    expect(document.activeElement).toBe(document.body);
  });

  it('opens nothing once the notice closed while it saved, the details on its route (AI)', async () => {
    const gate = Promise.withResolvers<undefined>();
    const graph = repoGraph([repoNodeJson(7), repoNodeJson(8)]);
    server.use(
      graphqlHandler(async (body) => {
        if (Object.values(body.variables).includes('saved-7')) {
          await gate.promise;
        }
        return answerFromGraph(graph, body);
      }),
    );
    narrowWindow();
    inertAwareFocus();
    window.history.replaceState(null, '', '#/repo/example-org/saved-7');
    await openLibrary();
    await waitFor(() => {
      expect(notice('example-org/saved-7')).not.toBeNull();
    });

    fireEvent.click(screen.getByRole('button', { name: he['repoRoute.save'] }));
    await screen.findByRole('button', { name: he['repoRoute.saving'] });
    fireEvent.keyDown(document.body, { key: 'Escape' });
    await expectClosed();
    const focused = document.activeElement;

    // The save ends: the repository is in the library, and nothing opens over it.
    gate.resolve(undefined);
    await waitFor(() => {
      expect(document.querySelectorAll('.rn-card')).toHaveLength(3);
    });
    await act(() => Promise.resolve());
    expect(details()).toBeNull();
    expect(document.querySelectorAll('[inert]')).toHaveLength(0);
    expect(document.activeElement).toBe(focused);

    // A save that ends on its route opens the details there, which say it was just saved.
    goTo('#/repo/example-org/saved-8');
    await waitFor(() => {
      expect(notice('example-org/saved-8')).not.toBeNull();
    });
    fireEvent.click(screen.getByRole('button', { name: he['repoRoute.save'] }));
    const sheet = await screen.findByRole('complementary', { name: he['details.label'] });
    expect(within(sheet).getByRole('heading', { level: 2 }).textContent).toContain('saved-8');
    expect(await within(sheet).findByText(he['details.justSaved'])).toBeTruthy();
  });
});
