// D64 (S4): the dashboard's library in the new look, the look of a fresh profile: its sidebar,
// head, filter bar, poster grid and details sheet, the top menu's way back to the original look
// in one press, and the way here again from the original look's header. The data never changes.
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import { storedRepo } from '../../../../tests/fixtures/corpus';
import { defaultAnswers, playBackground } from '../../../../tests/support/background';
import {
  cardButton,
  cleanLibraryPage,
  connectAccount as connect,
  openNewLibrary,
  prepareLibraryPage,
} from '../../../../tests/support/new-look-library';
import { plain } from '../../../../tests/support/ui';
import { createRepoStore } from '@/features/corpus/repo-store';
import { DashboardApp } from '@/features/dashboard-ui/DashboardApp';
import { SETTINGS_KEY } from '@/features/settings/settings-schema';
import { createSettingsStore } from '@/features/settings/settings-store';
import { getDb } from '@/shared/db/db';
import { en } from '@/shared/i18n/en';
import { he } from '@/shared/i18n/he';
import { SHEET_ROOM_QUERY } from './use-narrow-window';

async function seedRepos(): Promise<void> {
  await createRepoStore(getDb()).putMany([
    storedRepo(1, {
      fullName: 'example-org/catalog',
      htmlUrl: 'https://github.com/example-org/catalog',
      description: 'A catalog of stars',
      topics: ['maps', 'search'],
    }),
    storedRepo(2, { fullName: 'example-org/atlas', description: 'מפות ואריחים' }),
    storedRepo(3, {
      fullName: 'example-user/dotfiles',
      description: 'Shell settings',
      starredAt: null,
      sources: { starred: false, owned: true },
    }),
  ]);
}

async function storedNames(): Promise<readonly string[]> {
  const rows = await getDb().repos.toArray();
  return rows.map((row) => row.fullName).sort();
}

async function openLibrary(): Promise<void> {
  await connect();
  await seedRepos();
  await openNewLibrary(3);
}

beforeEach(prepareLibraryPage);

afterEach(cleanLibraryPage);

describe('the library in the new look', () => {
  it('opens a fresh profile in the new look, right to left, with every part of the library', async () => {
    await openLibrary();

    expect(document.documentElement.getAttribute('data-look')).toBe('new');
    expect(document.documentElement.getAttribute('dir')).toBe('rtl');
    const sidebar = screen.getByRole('complementary', { name: he['sidebar.label'] });
    expect(
      within(sidebar).getByRole('button', { name: /^הכול/ }).getAttribute('aria-pressed'),
    ).toBe('true');
    expect(within(sidebar).getByRole('searchbox', { name: he['search.label'] })).toBeTruthy();
    expect(within(sidebar).getByRole('group', { name: he['sync.label'] })).toBeTruthy();
    // Round 25: an owner's row starts with its letter on a round disc, as on the cards.
    const owner = within(sidebar).getByRole('button', { name: /^example-user/u });
    expect(owner.querySelector('.rn-side-avatar')?.textContent).toBe('E');
    expect(owner.querySelector('svg')).toBeNull();
    expect(screen.getByRole('group', { name: he['filters.label'] })).toBeTruthy();
    expect(screen.getByRole('list', { name: he['grid.label'] })).toBeTruthy();
    expect(screen.getByRole('button', { name: he['triage.start'] })).toBeTruthy();
    // Today's header is not drawn; the new look's menu takes its place.
    expect(screen.queryByRole('banner')).toBeNull();
    expect(screen.getByRole('button', { name: he['look.menu.label'] })).toBeTruthy();
  });

  it('lines an English description up with the page start, and a Hebrew one as it reads', async () => {
    await openLibrary();

    const descriptions = Array.from(document.querySelectorAll('.rn-card-desc'));
    const directions = Object.fromEntries(
      descriptions.map((element) => [element.textContent, element.getAttribute('dir')]),
    );
    expect(directions).toMatchObject({ 'A catalog of stars': 'ltr', 'מפות ואריחים': 'rtl' });
  });

  it('opens a repository in the sheet and closes it with Escape, back on its card', async () => {
    await openLibrary();
    const button = cardButton('example-org/catalog');

    fireEvent.click(button);

    const sheet = await screen.findByRole('complementary', { name: he['details.label'] });
    expect(within(sheet).getByRole('heading', { level: 2 }).textContent).toContain('catalog');
    expect(
      within(sheet)
        .getByRole('link', { name: /GitHub/ })
        .getAttribute('href'),
    ).toBe('https://github.com/example-org/catalog');
    expect(document.querySelector('.rn-app-sheet')).not.toBeNull();

    fireEvent.keyDown(sheet, { key: 'Escape' });

    await waitFor(() => {
      expect(screen.queryByRole('complementary', { name: he['details.label'] })).toBeNull();
    });
    await waitFor(() => {
      expect(document.activeElement).toBe(cardButton('example-org/catalog'));
    });
  });

  it('makes the details a modal on a narrow window, no card under it in reach (review G)', async () => {
    vi.stubGlobal('matchMedia', (query: string) => ({
      matches: query === SHEET_ROOM_QUERY,
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    }));
    // jsdom has no inert: a part under it takes no focus, as in a browser.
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

    // A press on the backdrop closes the details too.
    fireEvent.click(cardButton('example-org/catalog'));
    await screen.findByRole('complementary', { name: he['details.label'] });
    fireEvent.click(document.querySelector('.rn-sheet-backdrop') ?? document.body);
    await waitFor(() => {
      expect(screen.queryByRole('complementary', { name: he['details.label'] })).toBeNull();
    });
  });

  it('shows what a repository is, its topics, and copies its address', async () => {
    const writeText = vi.fn(() => Promise.resolve());
    // jsdom has no clipboard: the page's navigator, with one.
    const withClipboard = new Proxy(navigator, {
      get: (target, key): unknown =>
        key === 'clipboard' ? { writeText } : (Reflect.get(target, key, target) as unknown),
    });
    vi.stubGlobal('navigator', withClipboard);
    await openLibrary();
    fireEvent.click(cardButton('example-org/catalog'));
    const sheet = await screen.findByRole('complementary', { name: he['details.label'] });

    expect(within(sheet).getByText(he['nav.starred'])).toBeTruthy();
    expect(
      within(sheet).getByRole('heading', { level: 3, name: he['look.sheet.topics'] }),
    ).toBeTruthy();
    expect(
      within(sheet)
        .getAllByRole('listitem')
        .map((item) => item.textContent),
    ).toEqual(expect.arrayContaining(['maps', 'search']));
    fireEvent.click(within(sheet).getByRole('button', { name: he['look.sheet.copy'] }));

    await waitFor(() => {
      expect(writeText).toHaveBeenCalledWith('https://github.com/example-org/catalog');
    });
    expect(await within(sheet).findByText(he['look.sheet.copied'])).toBeTruthy();
    fireEvent.click(within(sheet).getByRole('button', { name: he['details.close'] }));
    await waitFor(() => {
      expect(screen.queryByRole('complementary', { name: he['details.label'] })).toBeNull();
    });
  });

  it('shows and says when the address could not be copied (review P)', async () => {
    const writeText = vi.fn(() => Promise.reject(new Error('Refused.')));
    vi.stubGlobal(
      'navigator',
      new Proxy(navigator, {
        get: (target, key): unknown =>
          key === 'clipboard' ? { writeText } : (Reflect.get(target, key, target) as unknown),
      }),
    );
    await openLibrary();
    fireEvent.click(cardButton('example-org/catalog'));
    const sheet = await screen.findByRole('complementary', { name: he['details.label'] });

    fireEvent.click(within(sheet).getByRole('button', { name: he['look.sheet.copy'] }));

    const failed = await within(sheet).findByText(he['look.card.copyFailed']);
    expect(failed.getAttribute('role')).toBe('status');
    expect(failed.classList.contains('sr-only')).toBe(false);
  });

  it("opens today's filters in a panel and today's save form in a dialog", async () => {
    // jsdom has no modal dialogs: this one only opens.
    // eslint-disable-next-line functional/immutable-data -- jsdom lacks the method the page calls.
    Object.defineProperty(HTMLDialogElement.prototype, 'showModal', {
      configurable: true,
      value(this: HTMLDialogElement) {
        this.setAttribute('open', '');
      },
    });
    await openLibrary();
    const bar = screen.getByRole('group', { name: he['filters.label'] });
    const filters = within(bar).getByRole('button', { name: he['filters.label'] });

    fireEvent.click(filters);

    expect(filters.getAttribute('aria-expanded')).toBe('true');
    const panel = document.getElementById(filters.getAttribute('aria-controls') ?? '');
    expect(panel?.hidden).toBe(false);
    expect(within(panel ?? document.body).getAllByRole('combobox').length).toBeGreaterThan(1);

    fireEvent.click(within(bar).getByRole('button', { name: he['look.bar.add'] }));

    const dialog = document.querySelector('dialog');
    expect(dialog?.hasAttribute('open')).toBe(true);
    expect(within(dialog ?? document.body).getByRole('textbox')).toBeTruthy();
  });

  it('shows the three most used tags, the others behind "more"', async () => {
    const stamp = { updatedAt: '2026-12-01T09:00:00.000Z', deletedAt: null, deviceId: 'd' };
    const names = ['go', 'maps', 'tiles', 'web'];
    await getDb().tags.bulkPut(
      names.map((name) => ({ id: name, name, normalized: name, color: null, ...stamp })),
    );
    await getDb().repoTags.bulkPut(
      names.map((tagId) => ({ repoId: 1, tagId, origin: 'manual' as const, ...stamp })),
    );
    await openLibrary();
    const sidebar = screen.getByRole('complementary', { name: he['sidebar.label'] });
    const more = await within(sidebar).findByRole('button', { name: plain('עוד 1') });

    expect(
      sidebar.querySelectorAll('.rn-tag-list .rn-tone-sky, .rn-tag-list [class*="rn-tone-"]'),
    ).toHaveLength(3);
    fireEvent.click(more);

    expect(more.getAttribute('aria-expanded')).toBe('true');
    expect(sidebar.querySelectorAll('.rn-tag-list [class*="rn-tone-"]')).toHaveLength(4);
    expect(more.textContent).toBe(he['look.side.tagsLess']);
  });

  it("opens today's folder form under the folders' head and makes the folder", async () => {
    await openLibrary();
    const sidebar = screen.getByRole('complementary', { name: he['sidebar.label'] });
    const add = within(sidebar).getByRole('button', { name: he['folders.new'] });

    fireEvent.click(add);

    expect(add.getAttribute('aria-expanded')).toBe('true');
    const field = within(sidebar).getByRole('textbox', { name: he['folders.new.name'] });
    fireEvent.change(field, { target: { value: 'Maps' } });
    fireEvent.click(within(sidebar).getByRole('button', { name: he['folders.new.create'] }));

    await waitFor(async () => {
      expect((await getDb().folders.toArray()).map((folder) => folder.name)).toEqual(['Maps']);
    });
    expect(await within(sidebar).findByRole('button', { name: /^Maps/ })).toBeTruthy();
  });

  it('selects from the filter bar, with select all and the bar of actions', async () => {
    await openLibrary();
    const bar = screen.getByRole('group', { name: he['filters.label'] });
    const select = within(bar).getByRole('button', { name: he['bulk.mode'] });
    expect(screen.queryByRole('checkbox', { name: he['bulk.selectAll'] })).toBeNull();
    // The history link is in the top menu, not over the grid.
    expect(screen.queryByRole('link', { name: he['bulk.undo.history'] })).toBeNull();

    fireEvent.click(select);

    expect(select.getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(screen.getByRole('checkbox', { name: he['bulk.selectAll'] }));
    expect(await screen.findByRole('region', { name: he['bulk.bar.label'] })).toBeTruthy();
    fireEvent.click(select);
    expect(select.getAttribute('aria-pressed')).toBe('false');
    await waitFor(() => {
      expect(screen.queryByRole('region', { name: he['bulk.bar.label'] })).toBeNull();
    });
  });

  it('keeps the bar on one line beside the details, every control still named', async () => {
    await openLibrary();
    const bar = screen.getByRole('group', { name: he['filters.label'] });
    fireEvent.click(cardButton('example-org/catalog'));
    await screen.findByRole('complementary', { name: he['details.label'] });

    expect(bar.className).toContain('rn-bar-compact');
    expect(within(bar).getByRole('combobox', { name: he['filters.language'] })).toBeTruthy();
    expect(within(bar).getByRole('combobox', { name: he['sort.label'] })).toBeTruthy();
    expect(within(bar).getByRole('button', { name: he['look.bar.add'] })).toBeTruthy();
    // Round 25: "Select" stays, as its check icon only on a filled disc like the globe, named and
    // titled, before the add button.
    const select = within(bar).getByRole('button', { name: he['bulk.mode'] });
    expect(select.getAttribute('title')).toBe(he['bulk.mode']);
    expect(select.className).toBe('rn-chip rn-chip-icon');
    expect(select.getAttribute('aria-pressed')).toBe('false');
    expect(
      select.compareDocumentPosition(within(bar).getByRole('button', { name: he['look.bar.add'] })),
    ).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
  });

  it('puts the focus on the search with Ctrl K', async () => {
    await openLibrary();

    fireEvent.keyDown(window, { key: 'k', code: 'KeyK', ctrlKey: true });

    expect(document.activeElement).toBe(
      screen.getByRole('searchbox', { name: he['search.label'] }),
    );
  });

  it('goes back to the original look in one press and here again, the data unchanged', async () => {
    await openLibrary();
    const before = await storedNames();

    fireEvent.click(screen.getByRole('button', { name: he['look.menu.label'] }));
    fireEvent.click(screen.getByRole('menuitem', { name: /חזרה לעיצוב המקורי/ }));

    await waitFor(() => {
      expect(document.documentElement.getAttribute('data-look')).toBe('original');
    });
    expect(screen.getByRole('banner')).toBeTruthy();
    expect(document.querySelector('.rn-app')).toBeNull();
    expect((await fakeBrowser.storage.local.get(SETTINGS_KEY))[SETTINGS_KEY]).toMatchObject({
      look: 'original',
    });
    await waitFor(() => {
      expect(document.activeElement?.textContent).toBe(he['look.switch.toNew']);
    });

    fireEvent.click(screen.getByRole('button', { name: he['look.switch.toNew'] }));

    await waitFor(() => {
      expect(document.documentElement.getAttribute('data-look')).toBe('new');
    });
    await waitFor(() => {
      expect(document.activeElement).toBe(
        screen.getByRole('button', { name: he['look.menu.label'] }),
      );
    });
    expect(await storedNames()).toEqual(before);
  });

  it('reads left to right in English', async () => {
    await createSettingsStore().save({ locale: 'en' });
    await connect();
    await seedRepos();
    playBackground(defaultAnswers());
    render(<DashboardApp />);

    await screen.findByRole('heading', { level: 1, name: en['head.all.title'] });
    expect(document.documentElement.getAttribute('dir')).toBe('ltr');
    expect(screen.getByRole('group', { name: en['filters.label'] })).toBeTruthy();

    await act(async () => {
      await createSettingsStore().save({ look: 'original' });
    });
    await waitFor(() => {
      expect(screen.getByRole('banner')).toBeTruthy();
    });
  });
});
