// T7.09: the content script asks the background for its context (the token's login, the
// language, the injection switches and whether its own page is hidden), hides or shows its own
// page, and reports missing anchors. Security review L3: a page learns only whether it is hidden
// itself, never the list of hidden pages, and a hide names the page the content script rendered.
import { describe, expect, it } from 'vitest';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import {
  DASHBOARD_SENDER,
  FOREIGN_SENDER,
  appRouter,
  ask,
  githubSender,
} from '../../../tests/support/inject';
import { createInjectHandlers } from './inject-handlers';
import { DEFAULT_INJECT_SETTINGS, INJECT_DIAGNOSTICS_KEY } from './inject-settings';

function router(viewer: string | null = 'example-user') {
  return appRouter(
    createInjectHandlers({
      viewerLogin: () => Promise.resolve(viewer),
      locale: () => Promise.resolve('he'),
    }),
  );
}

const STARS = githubSender('/example-user?tab=stars&page=2');

describe('inject/context', () => {
  it('gives the login of the token, the language, the switches and whether the page is hidden', async () => {
    expect(await ask(router(), githubSender('/example-org/toolkit'), 'inject/context', {})).toEqual(
      {
        success: true,
        data: {
          viewerLogin: 'example-user',
          locale: 'he',
          enabled: true,
          surfaces: DEFAULT_INJECT_SETTINGS.surfaces,
          hiddenHere: false,
        },
      },
    );
  });

  it('says whether the sender page is hidden, and never which other pages are', async () => {
    const routed = router();
    await ask(routed, STARS, 'inject/hidePage', { hidden: true, pageKey: 'stars:example-user' });
    const toolkit = githubSender('/example-org/toolkit');
    await ask(routed, toolkit, 'inject/hidePage', {
      hidden: true,
      pageKey: 'repo:example-org/toolkit',
    });

    const onStars = await ask(routed, STARS, 'inject/context', {});
    const elsewhere = await ask(routed, githubSender('/example-org'), 'inject/context', {});

    expect(onStars).toMatchObject({ success: true, data: { hiddenHere: true } });
    expect(elsewhere).toMatchObject({ success: true, data: { hiddenHere: false } });
    expect(JSON.stringify(onStars)).not.toContain('toolkit');
  });

  it('answers only the content script', async () => {
    expect(await ask(router(), DASHBOARD_SENDER, 'inject/context', {})).toEqual({
      success: false,
      error: 'errors.messaging.forbidden',
    });
    expect(await ask(router(), FOREIGN_SENDER, 'inject/context', {})).toEqual({
      success: false,
      error: 'errors.messaging.forbidden',
    });
  });
});

describe('inject/hidePage', () => {
  it("hides and shows again the sender's own page, by its key", async () => {
    const routed = router();

    const hidden = await ask(routed, STARS, 'inject/hidePage', {
      hidden: true,
      pageKey: 'stars:example-user',
    });
    const shown = await ask(routed, STARS, 'inject/hidePage', {
      hidden: false,
      pageKey: 'stars:example-user',
    });

    expect(hidden).toEqual({ success: true, data: { hiddenHere: true } });
    expect(shown).toEqual({ success: true, data: { hiddenHere: false } });
  });

  it('refuses a key that is not the page the sender is on now', async () => {
    const routed = router();

    expect(
      await ask(routed, githubSender('/example-org/other'), 'inject/hidePage', {
        hidden: true,
        pageKey: 'repo:example-org/toolkit',
      }),
    ).toEqual({ success: false, error: 'errors.inject.otherPage' });
    expect(
      await ask(routed, githubSender('/example-org/toolkit'), 'inject/context', {}),
    ).toMatchObject({ data: { hiddenHere: false } });
  });

  it('refuses a page without a surface', async () => {
    expect(
      await ask(router(), githubSender('/settings/profile'), 'inject/hidePage', {
        hidden: true,
        pageKey: 'owner:settings',
      }),
    ).toEqual({ success: false, error: 'errors.inject.otherPage' });
  });
});

describe('inject/diagnostic', () => {
  it('records a missing anchor without the URL of the page', async () => {
    const answer = await ask(
      router(),
      githubSender('/example-org/private-name'),
      'inject/diagnostic',
      { surface: 'repo-page', reason: 'missing-anchor', anchor: 'repo-title' },
    );

    expect(answer).toEqual({ success: true, data: { recorded: true } });
    const stored = JSON.stringify(await fakeBrowser.storage.local.get(INJECT_DIAGNOSTICS_KEY));
    expect(stored).toContain('repo-title');
    expect(stored).not.toContain('private-name');
  });
});
