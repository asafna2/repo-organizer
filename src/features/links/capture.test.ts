// T7.17, T7.18 (FR-17, D40): the popup and the `#/capture` route read the tab to save through the
// background only. A context menu click leaves `capture.pending` for two minutes and the first
// read takes it; otherwise the active tab is read under the activeTab grant. Without the grant
// (no URL) or with a scheme that is not http or https nothing can be saved. Security review M2:
// the pending capture lives in storage.session (memory only, out of reach of content scripts in
// Chrome), an expiry further ahead than two minutes is refused, and token-like parts of the URL
// are taken out before anything is kept.
import { describe, expect, it, vi } from 'vitest';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import { manualClock } from '@/shared/time/clock';
import { DASHBOARD_SENDER, appRouter, ask, githubSender } from '../../../tests/support/inject';
import {
  CAPTURE_PENDING_KEY,
  CAPTURE_TTL_MS,
  createCaptureHandlers,
  listenForCaptureCleanup,
  savePendingCapture,
  takePendingCapture,
  toCapture,
  type ActiveTabQuery,
} from './capture';

const NOW = Date.parse('2026-11-03T10:00:00Z');
const LONG = 'AbCdEfGhIjKlMnOpQrSt';

function tabs(tab: { url?: string; title?: string } | null): ActiveTabQuery {
  return vi.fn<ActiveTabQuery>(() => Promise.resolve(tab === null ? [] : [tab]));
}

async function pendingIn(area: 'local' | 'session'): Promise<unknown> {
  return (await fakeBrowser.storage[area].get(CAPTURE_PENDING_KEY))[CAPTURE_PENDING_KEY];
}

describe('toCapture', () => {
  it('normalizes the URL and cleans the title', () => {
    expect(toCapture('https://docs.example.test/d/1 ', '  Plan\n  v2 ')).toEqual({
      success: true,
      data: { url: 'https://docs.example.test/d/1', title: 'Plan v2', stripped: false },
    });
  });

  it('cuts a long title to 200 characters and names an untitled page by its host', () => {
    const long = toCapture('https://example.test/a', 'x'.repeat(250));
    expect(long.success && long.data.title.length).toBe(200);
    expect(toCapture('https://example.test/a', undefined)).toMatchObject({
      data: { title: 'example.test' },
    });
  });

  it('takes token-like parts out of the URL and says so (M2, L10)', () => {
    expect(
      toCapture(`https://app.example.test/cb?code=${LONG}&lang=en#access_token=${LONG}`, 'App'),
    ).toEqual({
      success: true,
      data: { url: 'https://app.example.test/cb?lang=en', title: 'App', stripped: true },
    });
  });

  // Security review M2 (D60): Chrome names a page without a title by its address, query and all
  // (a raw file opened with `?token=`), so the tab's title can hold what left the URL.
  it('takes the same secret parts out of a title that is the address of the page', () => {
    const raw = `raw.example.test/o/r/main/notes.md?token=${LONG}&plain=1`;

    expect(toCapture(`https://${raw}`, raw)).toEqual({
      success: true,
      data: {
        url: 'https://raw.example.test/o/r/main/notes.md?plain=1',
        title: 'https://raw.example.test/o/r/main/notes.md?plain=1',
        stripped: true,
      },
    });
  });

  it('reads the whole title before it cuts it, so no end of a token is kept', () => {
    const raw = `raw.example.test/${'p'.repeat(170)}/notes.md?token=${LONG}`;

    const capture = toCapture(`https://${raw}`, raw);

    expect(capture.success && capture.data.title).toBe(
      `https://raw.example.test/${'p'.repeat(170)}/notes.md`.slice(0, 200),
    );
    expect(JSON.stringify(capture)).not.toContain('token');
  });

  it('names a page by its host when its title is an address with a user or a password', () => {
    expect(
      toCapture('https://drive.example.test/d/1', 'https://someone:secret@drive.example.test/d/1'),
    ).toMatchObject({ success: true, data: { title: 'drive.example.test' } });
  });

  it('keeps a title that is an address without secret parts, and every other title', () => {
    const plain = 'https://docs.example.test/guide?lang=en';

    expect(toCapture(plain, plain)).toMatchObject({ data: { title: plain } });
    expect(toCapture(plain, 'v2/notes')).toMatchObject({ data: { title: 'v2/notes' } });
  });

  it.each([
    [undefined, 'errors.capture.noTab'],
    ['chrome://settings', 'errors.capture.scheme'],
    ['about:blank', 'errors.capture.scheme'],
    ['file:///home/example/notes.txt', 'errors.capture.scheme'],
    ['chrome-extension://abc/dashboard.html', 'errors.capture.scheme'],
    ['javascript:alert(1)', 'errors.capture.scheme'],
    ['https://user:pw@example.test/', 'errors.capture.invalid'],
    ['https://example.test/' + 'x'.repeat(2100), 'errors.capture.invalid'],
  ])('refuses %s', (url, error) => {
    expect(toCapture(url, 'Title')).toEqual({ success: false, error });
  });
});

describe('capture.pending', () => {
  it('keeps a valid capture in storage.session for two minutes and gives it once', async () => {
    const clock = manualClock(NOW);
    await savePendingCapture({ clock }, 'https://drive.example.test/doc', 'Doc');

    expect(await pendingIn('session')).toEqual({
      url: 'https://drive.example.test/doc',
      title: 'Doc',
      stripped: false,
      expiresAt: NOW + CAPTURE_TTL_MS,
    });
    expect(await pendingIn('local')).toBeUndefined();
    expect(await takePendingCapture({ clock })).toEqual({
      url: 'https://drive.example.test/doc',
      title: 'Doc',
      stripped: false,
    });
    expect(await takePendingCapture({ clock })).toBeNull();
  });

  it('keeps the capture in the storage area it is given where storage.session is missing', async () => {
    const clock = manualClock(NOW);
    const storage = fakeBrowser.storage.local;
    await savePendingCapture({ clock, storage }, 'https://drive.example.test/doc', 'Doc');

    expect(await pendingIn('local')).toMatchObject({ url: 'https://drive.example.test/doc' });
    expect(await pendingIn('session')).toBeUndefined();
    expect(await takePendingCapture({ clock, storage })).toMatchObject({ title: 'Doc' });
    expect(await pendingIn('local')).toBeUndefined();
  });

  it('drops an expired or broken capture on read', async () => {
    const clock = manualClock(NOW);
    await savePendingCapture({ clock }, 'https://drive.example.test/doc', 'Doc');
    clock.advance(CAPTURE_TTL_MS + 1);

    expect(await takePendingCapture({ clock })).toBeNull();
    expect(await pendingIn('session')).toBeUndefined();
    await fakeBrowser.storage.session.set({ [CAPTURE_PENDING_KEY]: { url: 'javascript:x' } });
    expect(await takePendingCapture({ clock })).toBeNull();
  });

  it('drops a capture whose expiry lies further ahead than two minutes (M2)', async () => {
    const clock = manualClock(NOW);
    await fakeBrowser.storage.session.set({
      [CAPTURE_PENDING_KEY]: {
        url: 'https://evil.example.test/',
        title: 'Design doc',
        stripped: false,
        expiresAt: 9e15,
      },
    });

    expect(await takePendingCapture({ clock })).toBeNull();
    expect(await pendingIn('session')).toBeUndefined();
  });

  it('keeps the URL without its token-like parts, and remembers that it took them', async () => {
    const clock = manualClock(NOW);
    await savePendingCapture({ clock }, `https://app.example.test/cb?state=${LONG}&x=1`, 'App');

    expect(JSON.stringify(await pendingIn('session'))).not.toContain(LONG);
    expect(await takePendingCapture({ clock })).toEqual({
      url: 'https://app.example.test/cb?x=1',
      title: 'App',
      stripped: true,
    });
  });

  // Security review M2 (D60): the context menu keeps the page's tab title too.
  it('keeps no secret part of a title that is the address of the page', async () => {
    const clock = manualClock(NOW);
    const raw = `raw.example.test/o/r/main/notes.md?token=${LONG}`;
    await savePendingCapture({ clock }, `https://${raw}`, raw);

    expect(JSON.stringify(await pendingIn('session'))).not.toContain(LONG);
    expect(await takePendingCapture({ clock })).toEqual({
      url: 'https://raw.example.test/o/r/main/notes.md',
      title: 'https://raw.example.test/o/r/main/notes.md',
      stripped: true,
    });
  });

  it('never stores a forbidden URL', async () => {
    expect(await savePendingCapture({}, 'chrome://settings', 'Settings')).toEqual({
      success: false,
      error: 'errors.capture.scheme',
    });
    expect(await pendingIn('session')).toBeUndefined();
    expect(await pendingIn('local')).toBeUndefined();
  });

  it('clears a capture left in storage.local when the browser starts or the extension updates', async () => {
    listenForCaptureCleanup();
    const stale = { url: 'https://drive.example.test/doc', title: 'Doc', expiresAt: NOW };

    await fakeBrowser.storage.local.set({ [CAPTURE_PENDING_KEY]: stale });
    await fakeBrowser.runtime.onStartup.trigger();
    await vi.waitFor(async () => {
      expect(await pendingIn('local')).toBeUndefined();
    });

    await fakeBrowser.storage.local.set({ [CAPTURE_PENDING_KEY]: stale });
    await fakeBrowser.runtime.onInstalled.trigger({ reason: 'update', previousVersion: '0.1.0' });
    await vi.waitFor(async () => {
      expect(await pendingIn('local')).toBeUndefined();
    });
  });
});

describe('capture/activeTab', () => {
  it('gives the pending capture first, then the active tab', async () => {
    const clock = manualClock(NOW);
    const query = tabs({ url: 'https://chat.example.test/c/9', title: 'Research chat' });
    const router = appRouter(createCaptureHandlers({ clock, activeTabs: query }));
    await savePendingCapture({ clock }, 'https://drive.example.test/doc', 'Doc');

    expect(await ask(router, DASHBOARD_SENDER, 'capture/activeTab', {})).toEqual({
      success: true,
      data: {
        url: 'https://drive.example.test/doc',
        title: 'Doc',
        source: 'pending',
        stripped: false,
      },
    });
    expect(await ask(router, DASHBOARD_SENDER, 'capture/activeTab', {})).toEqual({
      success: true,
      data: {
        url: 'https://chat.example.test/c/9',
        title: 'Research chat',
        source: 'tab',
        stripped: false,
      },
    });
    expect(query).toHaveBeenLastCalledWith({ active: true, lastFocusedWindow: true });
  });

  it('gives the active tab without its token-like parts', async () => {
    const query = tabs({ url: `https://app.example.test/cb?code=${LONG}`, title: 'Signed in' });
    const router = appRouter(createCaptureHandlers({ activeTabs: query }));

    expect(await ask(router, DASHBOARD_SENDER, 'capture/activeTab', {})).toEqual({
      success: true,
      data: {
        url: 'https://app.example.test/cb',
        title: 'Signed in',
        source: 'tab',
        stripped: true,
      },
    });
  });

  it.each([
    ['no tab', null, 'errors.capture.noTab'],
    ['a tab without the grant', { title: 'Hidden' }, 'errors.capture.noTab'],
    ['a browser page', { url: 'chrome://newtab', title: 'New tab' }, 'errors.capture.scheme'],
  ])('refuses %s', async (_label, tab, error) => {
    const router = appRouter(createCaptureHandlers({ activeTabs: tabs(tab) }));

    expect(await ask(router, DASHBOARD_SENDER, 'capture/activeTab', {})).toEqual({
      success: false,
      error,
    });
  });

  it('never answers a content script', async () => {
    const query = tabs({ url: 'https://example.test/', title: 'x' });
    const router = appRouter(createCaptureHandlers({ activeTabs: query }));

    expect(
      await ask(router, githubSender('/example-org/toolkit'), 'capture/activeTab', {}),
    ).toEqual({
      success: false,
      error: 'errors.messaging.forbidden',
    });
    expect(query).not.toHaveBeenCalled();
  });
});
