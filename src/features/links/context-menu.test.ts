// T7.18 (FR-17, D40): "Save as a link to a repository..." on pages and on links. It is registered
// idempotently (removeAll, then create) in the extension's language; a click saves the link URL
// or the page URL and tab title as capture.pending and opens the dashboard at #/capture, with a
// fresh visit mark (code review M5: a dashboard tab already there reads the new capture). A
// forbidden URL is never saved, and nothing opens. The user's Errors page (2026-11-12): two
// registrations at once made the second create fail with an error nobody read, so registrations
// go one at a time and each create's error is read in its callback and logged as a warning. Code
// review L4: a create the browser never answers counts as failed after 5 seconds, and a callback
// that throws counts as failed at once, so the registrations after them still run.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import {
  browserLikeMenus,
  fakeMenus,
  listening,
  type BrowserLikeMenus,
} from '../../../tests/support/menus';
import type { Locale } from '@/shared/i18n/locale';
import { logger } from '@/shared/logger';
import { fixedClock } from '@/shared/time/clock';
import { CAPTURE_PENDING_KEY } from './capture';
import {
  SAVE_LINK_MENU_ID,
  handleMenuClick,
  listenForSaveLinkMenu,
  registerSaveLinkMenu,
  type LastErrorReader,
  type MenusApi,
} from './context-menu';

const WARNING = 'The save-as-link menu could not be created.';
const CREATE = `create:${SAVE_LINK_MENU_ID}`;
const english = (): Promise<Locale> => Promise.resolve('en');
const noError: LastErrorReader = () => undefined;

/** Security review M2: the pending capture lives in storage.session. */
async function pending(): Promise<unknown> {
  return (await fakeBrowser.storage.session.get(CAPTURE_PENDING_KEY))[CAPTURE_PENDING_KEY];
}

/** Listens with `menus` and `lastError`, in English; answers the quiet spy of the warnings. */
function listenQuietly(menus: MenusApi, lastError: LastErrorReader, locale = english) {
  const warn = vi.spyOn(logger, 'warn').mockImplementation(() => undefined);
  const { menus: withClicks } = listening(menus);
  listenForSaveLinkMenu({ menus: withClicks, locale, openDashboard: vi.fn(), lastError });
  return warn;
}

/** onInstalled and onStartup at the same start, as after a browser update. */
async function installAndStart(): Promise<void> {
  await Promise.all([
    fakeBrowser.runtime.onInstalled.trigger({ reason: 'chrome_update' }),
    fakeBrowser.runtime.onStartup.trigger(),
  ]);
}

/** `fail` on the first call, `then` on every later one. */
function failingFirst<A extends readonly unknown[], R>(
  fail: (...args: A) => R,
  then: (...args: A) => R,
): (...args: A) => R {
  let calls = 0;
  return (...args) => {
    calls += 1;
    return calls === 1 ? fail(...args) : then(...args);
  };
}

describe('registerSaveLinkMenu', () => {
  it('removes every item, then creates one for pages and links in the given language', async () => {
    const { menus, calls } = fakeMenus();

    await registerSaveLinkMenu(menus, 'he', noError);
    await registerSaveLinkMenu(menus, 'en', noError);

    expect(calls()).toEqual(['removeAll', CREATE, 'removeAll', CREATE]);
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
    const fake = browserLikeMenus({ refuseAll: true });

    await expect(registerSaveLinkMenu(fake.menus, 'en', fake.lastError)).rejects.toThrow(
      'Menus are not available.',
    );
    expect(fake.unchecked()).toEqual([]);
  });
});

describe('listenForSaveLinkMenu', () => {
  function listeningMenus() {
    const { menus, calls } = fakeMenus();
    return { ...listening(menus), calls };
  }

  it('registers the item on install and on startup, in the stored language', async () => {
    const { menus, calls } = listeningMenus();
    listenForSaveLinkMenu({ menus, locale: english, openDashboard: vi.fn(), lastError: noError });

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
    const warn = listenQuietly(fake.menus, fake.lastError);

    await installAndStart();
    await vi.waitFor(() => {
      expect(fake.answered()).toBe(2);
    });

    expect(fake.calls()).toEqual(['removeAll', CREATE, 'removeAll', CREATE]);
    expect([fake.items(), fake.unchecked()]).toEqual([[SAVE_LINK_MENU_ID], []]);
    expect(warn).not.toHaveBeenCalled();
  });

  // Code review L6d: the browser reports a refusal nobody read; the fake keeps those as unchecked.
  it('reads a refused create, leaving nothing unchecked, and logs it once as a warning', async () => {
    const fake = browserLikeMenus({ refuseAll: true });
    const warn = listenQuietly(fake.menus, fake.lastError);

    await fakeBrowser.runtime.onInstalled.trigger({ reason: 'install' });
    await vi.waitFor(() => {
      expect(warn).toHaveBeenCalled();
    });

    expect(warn).toHaveBeenCalledExactlyOnceWith(WARNING, { reason: 'Menus are not available.' });
    expect([fake.answered(), fake.unchecked(), fake.uncaught(), fake.items()]).toEqual([
      1,
      [],
      [],
      [],
    ]);
  });

  it('goes on registering after a refused create', async () => {
    const fake = browserLikeMenus({ refuseAll: true });
    listenQuietly(fake.menus, fake.lastError);

    await fakeBrowser.runtime.onInstalled.trigger({ reason: 'install' });
    await fakeBrowser.runtime.onStartup.trigger();

    await vi.waitFor(() => {
      expect(fake.answered()).toBe(2);
    });
    expect(fake.unchecked()).toEqual([]);
  });
});

interface Wiring {
  readonly menus: MenusApi;
  readonly lastError: LastErrorReader;
  readonly locale: () => Promise<Locale>;
}

const wired = (fake: BrowserLikeMenus): Wiring => ({
  menus: fake.menus,
  lastError: fake.lastError,
  locale: english,
});

/** A first registration that fails at each step, and the calls the fake sees in all. */
const FIRST_FAILURES: readonly {
  readonly what: string;
  readonly reason: string;
  readonly calls: readonly string[];
  readonly wire: (fake: BrowserLikeMenus) => Wiring;
}[] = [
  {
    what: 'the stored language cannot be read',
    reason: 'The settings could not be read.',
    calls: ['removeAll', CREATE],
    wire: (fake) => ({
      ...wired(fake),
      locale: failingFirst(
        () => Promise.reject(new Error('The settings could not be read.')),
        english,
      ),
    }),
  },
  {
    what: 'removeAll is refused',
    reason: 'The menus could not be cleared.',
    calls: ['removeAll', CREATE],
    wire: (fake) => {
      const refused: MenusApi['removeAll'] = () =>
        Promise.reject(new Error('The menus could not be cleared.'));
      const removeAll = failingFirst(refused, fake.menus.removeAll);
      return { ...wired(fake), menus: { ...fake.menus, removeAll } };
    },
  },
  {
    what: 'create throws at once',
    reason: 'Invalid value for argument 1.',
    calls: ['removeAll', 'removeAll', CREATE],
    wire: (fake) => {
      const thrown: MenusApi['create'] = () => {
        throw new Error('Invalid value for argument 1.');
      };
      const create = failingFirst(thrown, fake.menus.create);
      return { ...wired(fake), menus: { ...fake.menus, create } };
    },
  },
  {
    what: 'the refusal has no message',
    reason: 'The menu item was not created.',
    calls: ['removeAll', CREATE, 'removeAll', CREATE],
    wire: (fake) => {
      const bare: LastErrorReader = () => ({});
      return { ...wired(fake), lastError: failingFirst(bare, fake.lastError) };
    },
  },
];

// Code review L4: every registration settles, whatever the browser does, so the next one runs.
describe('the registration chain', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('counts a create the browser never answers as failed after 5 seconds, and goes on', async () => {
    vi.useFakeTimers();
    const fake = browserLikeMenus({ loseFirstAnswer: true });
    const warn = listenQuietly(fake.menus, fake.lastError);

    await installAndStart();
    await vi.advanceTimersByTimeAsync(4_999);
    expect([fake.calls(), warn.mock.calls]).toEqual([['removeAll', CREATE], []]);

    await vi.advanceTimersByTimeAsync(1);
    await vi.advanceTimersByTimeAsync(10);

    expect(warn).toHaveBeenCalledExactlyOnceWith(WARNING, {
      reason: 'The browser did not answer within 5000 ms.',
    });
    expect(fake.calls()).toEqual(['removeAll', CREATE, 'removeAll', CREATE]);
    expect([fake.items(), fake.answered(), fake.uncaught()]).toEqual([[SAVE_LINK_MENU_ID], 1, []]);
  });

  it('counts a callback that throws as failed, and goes on', async () => {
    const fake = browserLikeMenus();
    const thrown = () => {
      throw new Error('Extension context invalidated.');
    };
    const warn = listenQuietly(fake.menus, failingFirst(thrown, fake.lastError));

    await installAndStart();
    await vi.waitFor(() => {
      expect(fake.answered()).toBe(2);
    });

    expect(warn).toHaveBeenCalledExactlyOnceWith(WARNING, {
      reason: 'Extension context invalidated.',
    });
    expect(fake.calls()).toEqual(['removeAll', CREATE, 'removeAll', CREATE]);
    expect([fake.items(), fake.unchecked(), fake.uncaught()]).toEqual([
      [SAVE_LINK_MENU_ID],
      [],
      [],
    ]);
  });

  it.each(FIRST_FAILURES)(
    'logs a first registration that fails when $what, and goes on',
    async ({ reason, calls, wire }) => {
      const fake = browserLikeMenus();
      const { menus, lastError, locale } = wire(fake);
      const warn = listenQuietly(menus, lastError, locale);

      await installAndStart();
      await vi.waitFor(() => {
        expect(fake.calls()).toEqual(calls);
        expect(fake.answered()).toBe(calls.filter((call) => call === CREATE).length);
      });

      expect(warn).toHaveBeenCalledExactlyOnceWith(WARNING, { reason });
      expect([fake.items(), fake.unchecked(), fake.uncaught()]).toEqual([
        [SAVE_LINK_MENU_ID],
        [],
        [],
      ]);
    },
  );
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
