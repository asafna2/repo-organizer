// T7.18 (FR-17, D40): "Save as a link to a repository..." on pages and on links. It is registered
// idempotently (removeAll, then create) in the extension's language; a click saves the link URL
// or the page URL and tab title as capture.pending and opens the dashboard at #/capture, with a
// fresh visit mark (code review M5: a dashboard tab already there reads the new capture). A
// forbidden URL is never saved, and nothing opens. The user's Errors page (2026-11-12): two
// registrations at once made the second create fail with an error nobody read, so registrations
// go one at a time and each create's error is read in its callback and logged as a warning.
import { describe, expect, it, vi } from 'vitest';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import { logger } from '@/shared/logger';
import { fixedClock } from '@/shared/time/clock';
import { CAPTURE_PENDING_KEY } from './capture';
import {
  SAVE_LINK_MENU_ID,
  handleMenuClick,
  listenForSaveLinkMenu,
  registerSaveLinkMenu,
  type ListeningMenusApi,
  type MenuClickInfo,
  type MenusApi,
} from './context-menu';

function fakeMenus() {
  let seen: readonly string[] = [];
  const menus: MenusApi = {
    removeAll: vi.fn(() => {
      seen = [...seen, 'removeAll'];
      return Promise.resolve();
    }),
    create: vi.fn((properties: { readonly id: string }, onCreated?: () => void) => {
      seen = [...seen, `create:${properties.id}`];
      onCreated?.();
    }),
  };
  return { menus, calls: () => seen };
}

const later = () =>
  new Promise<void>((resolve) => {
    setTimeout(resolve, 0);
  });

/**
 * Menus that act like Chrome's: each call is applied when it arrives and answered a moment later,
 * an id is taken once, and a refused create shows in lastError only while its callback runs. A
 * refusal nobody read there, or sent without a callback, is what Chrome logs as "Unchecked
 * runtime.lastError". `refuseAll` refuses every create.
 */
function browserLikeMenus(refuseAll = false) {
  let items: readonly string[] = [];
  let calls: readonly string[] = [];
  let unchecked: readonly string[] = [];
  let answered = 0;
  let shown: { readonly message: string } | undefined;
  let reads = 0;
  const answer = async (refusal: string | null, onCreated: (() => void) | undefined) => {
    await later();
    shown = refusal === null ? undefined : { message: refusal };
    const before = reads;
    onCreated?.();
    unchecked = refusal !== null && reads === before ? [...unchecked, refusal] : unchecked;
    shown = undefined;
    answered += 1;
  };
  const refusalOf = (id: string): string | null => {
    if (refuseAll) {
      return 'Menus are not available.';
    }
    return items.includes(id) ? `Cannot create item with duplicate id ${id}` : null;
  };
  const menus: MenusApi = {
    removeAll: vi.fn(() => {
      calls = [...calls, 'removeAll'];
      items = [];
      return later();
    }),
    create: vi.fn((properties: { readonly id: string }, onCreated?: () => void) => {
      calls = [...calls, `create:${properties.id}`];
      const refusal = refusalOf(properties.id);
      items = refusal === null ? [...items, properties.id] : items;
      void answer(refusal, onCreated);
    }),
  };
  const lastError = () => {
    reads += 1;
    return shown;
  };
  return {
    ...{ menus, lastError, items: () => items, calls: () => calls },
    ...{ answered: () => answered, unchecked: () => unchecked },
  };
}

/** Security review M2: the pending capture lives in storage.session. */
async function pending(): Promise<unknown> {
  return (await fakeBrowser.storage.session.get(CAPTURE_PENDING_KEY))[CAPTURE_PENDING_KEY];
}

describe('registerSaveLinkMenu', () => {
  it('removes every item, then creates one for pages and links in the given language', async () => {
    const { menus, calls } = fakeMenus();

    await registerSaveLinkMenu(menus, 'he');
    await registerSaveLinkMenu(menus, 'en');

    expect(calls()).toEqual([
      'removeAll',
      `create:${SAVE_LINK_MENU_ID}`,
      'removeAll',
      `create:${SAVE_LINK_MENU_ID}`,
    ]);
    expect(menus.create).toHaveBeenNthCalledWith(
      1,
      { id: SAVE_LINK_MENU_ID, title: 'שמירה כקישור לריפו…', contexts: ['page', 'link'] },
      expect.any(Function),
    );
    expect(menus.create).toHaveBeenLastCalledWith(
      {
        id: SAVE_LINK_MENU_ID,
        title: 'Save as a link to a repository…',
        contexts: ['page', 'link'],
      },
      expect.any(Function),
    );
  });

  it('waits for the browser to create the item, reading its answer', async () => {
    const fake = browserLikeMenus();

    await registerSaveLinkMenu(fake.menus, 'en', fake.lastError);

    expect([fake.items(), fake.answered(), fake.unchecked()]).toEqual([[SAVE_LINK_MENU_ID], 1, []]);
  });

  it('rejects with the refusal, read in the callback, when the browser does not create it', async () => {
    const fake = browserLikeMenus(true);

    await expect(registerSaveLinkMenu(fake.menus, 'en', fake.lastError)).rejects.toThrow(
      'Menus are not available.',
    );
    expect(fake.unchecked()).toEqual([]);
  });
});

/** `menus` with an onClicked that keeps its listener, so a test can click the item. */
function listening(menus: MenusApi) {
  let clicked: ((info: MenuClickInfo, tab?: { readonly title?: string }) => void) | null = null;
  const withClicks: ListeningMenusApi = {
    ...menus,
    onClicked: {
      addListener: (listener) => {
        clicked = listener;
      },
    },
  };
  return { menus: withClicks, click: () => clicked };
}

describe('listenForSaveLinkMenu', () => {
  function listeningMenus() {
    const { menus, calls } = fakeMenus();
    return { ...listening(menus), calls };
  }

  it('registers the item on install and on startup, in the stored language', async () => {
    const { menus, calls } = listeningMenus();
    listenForSaveLinkMenu({ menus, locale: () => Promise.resolve('en'), openDashboard: vi.fn() });

    await fakeBrowser.runtime.onInstalled.trigger({ reason: 'install' });
    await fakeBrowser.runtime.onStartup.trigger();
    await vi.waitFor(() => {
      expect(calls()).toHaveLength(4);
    });
    expect(menus.create).toHaveBeenLastCalledWith(
      expect.objectContaining({ title: 'Save as a link to a repository…' }),
      expect.any(Function),
    );
  });

  it('handles a click on the item', async () => {
    const { menus, click } = listeningMenus();
    const openDashboard = vi.fn(() => Promise.resolve());
    listenForSaveLinkMenu({ menus, locale: () => Promise.resolve('he'), openDashboard });

    click()?.({ menuItemId: SAVE_LINK_MENU_ID, pageUrl: 'https://example.test/a' }, { title: 'A' });

    await vi.waitFor(() => {
      expect(openDashboard).toHaveBeenCalledWith('#/capture');
    });
  });

  // The user's Errors page (2026-11-12): "Unchecked runtime.lastError: Cannot create item with
  // duplicate id save-as-link". After a browser update, onInstalled and onStartup fire at the same
  // start; both registrations removed every item before either created one, so the second create
  // was refused, and nothing read the refusal.
  it('leaves one item, with no error, when install and startup register at once', async () => {
    const fake = browserLikeMenus();
    const warn = vi.spyOn(logger, 'warn').mockImplementation(() => undefined);
    const { menus } = listening(fake.menus);
    const locale = () => Promise.resolve('en' as const);
    listenForSaveLinkMenu({ menus, locale, openDashboard: vi.fn(), lastError: fake.lastError });

    await Promise.all([
      fakeBrowser.runtime.onInstalled.trigger({ reason: 'chrome_update' }),
      fakeBrowser.runtime.onStartup.trigger(),
    ]);
    await vi.waitFor(() => {
      expect(fake.answered()).toBe(2);
    });

    const create = `create:${SAVE_LINK_MENU_ID}`;
    expect(fake.calls()).toEqual(['removeAll', create, 'removeAll', create]);
    expect([fake.items(), fake.unchecked()]).toEqual([[SAVE_LINK_MENU_ID], []]);
    expect(warn).not.toHaveBeenCalled();
  });

  it('logs a refused create as a warning through the logger, never on the console', async () => {
    const fake = browserLikeMenus(true);
    const warn = vi.spyOn(logger, 'warn').mockImplementation(() => undefined);
    const consoleSpies = [vi.spyOn(console, 'error'), vi.spyOn(console, 'warn')];
    const { menus } = listening(fake.menus);
    const locale = () => Promise.resolve('en' as const);
    listenForSaveLinkMenu({ menus, locale, openDashboard: vi.fn(), lastError: fake.lastError });

    await fakeBrowser.runtime.onInstalled.trigger({ reason: 'install' });
    await vi.waitFor(() => {
      expect(warn).toHaveBeenCalledWith('The save-as-link menu could not be created.', {
        reason: 'Menus are not available.',
      });
    });

    expect(fake.unchecked()).toEqual([]);
    expect(consoleSpies.map((spy) => spy.mock.calls.length)).toEqual([0, 0]);
  });

  it('goes on registering after a refused create', async () => {
    const fake = browserLikeMenus(true);
    vi.spyOn(logger, 'warn').mockImplementation(() => undefined);
    const { menus } = listening(fake.menus);
    const locale = () => Promise.resolve('en' as const);
    listenForSaveLinkMenu({ menus, locale, openDashboard: vi.fn(), lastError: fake.lastError });

    await fakeBrowser.runtime.onInstalled.trigger({ reason: 'install' });
    await fakeBrowser.runtime.onStartup.trigger();

    await vi.waitFor(() => {
      expect(fake.answered()).toBe(2);
    });
    expect(fake.unchecked()).toEqual([]);
  });
});

describe('handleMenuClick', () => {
  const open = () => vi.fn(() => Promise.resolve());
  const NOW = Date.parse('2026-11-08T10:00:00Z');

  it('saves the clicked link, not the page, and opens #/capture', async () => {
    const openDashboard = open();

    const done = await handleMenuClick(
      {
        menuItemId: SAVE_LINK_MENU_ID,
        linkUrl: 'https://drive.example.test/doc',
        pageUrl: 'https://chat.example.test/c/1',
      },
      { title: 'The chat' },
      { openDashboard, clock: fixedClock(NOW) },
    );

    expect(done).toEqual({ success: true, data: undefined });
    expect(await pending()).toMatchObject({
      url: 'https://drive.example.test/doc',
      title: 'drive.example.test',
    });
    expect(openDashboard).toHaveBeenCalledWith('#/capture');
  });

  // Code review M5: a second capture opens a new hash, even on a tab still at the first one; L-C:
  // openDashboard adds the mark for #/capture (open-dashboard.test.ts), so the menu asks plainly.
  it('opens #/capture for every capture, leaving the visit mark to openDashboard', async () => {
    const openDashboard = open();
    const info = { menuItemId: SAVE_LINK_MENU_ID, pageUrl: 'https://example.test/b' };

    await handleMenuClick(info, undefined, { openDashboard, clock: fixedClock(NOW) });
    await handleMenuClick(info, undefined, { openDashboard, clock: fixedClock(NOW + 5000) });

    expect(openDashboard.mock.calls).toEqual([['#/capture'], ['#/capture']]);
  });

  it('saves the page URL and the tab title for a click on a page', async () => {
    await handleMenuClick(
      { menuItemId: SAVE_LINK_MENU_ID, pageUrl: 'https://chat.example.test/c/1' },
      { title: 'Deep research' },
      { openDashboard: open() },
    );

    expect(await pending()).toMatchObject({
      url: 'https://chat.example.test/c/1',
      title: 'Deep research',
    });
  });

  it('saves nothing and opens nothing for a forbidden URL or another menu item', async () => {
    const openDashboard = open();

    expect(
      await handleMenuClick(
        { menuItemId: SAVE_LINK_MENU_ID, pageUrl: 'chrome://settings' },
        { title: 'Settings' },
        { openDashboard },
      ),
    ).toEqual({ success: false, error: 'errors.capture.scheme' });
    expect(
      await handleMenuClick({ menuItemId: 'other', pageUrl: 'https://example.test/' }, undefined, {
        openDashboard,
      }),
    ).toEqual({ success: false, error: 'errors.messaging.unsupported' });
    expect(await pending()).toBeUndefined();
    expect(openDashboard).not.toHaveBeenCalled();
  });
});
