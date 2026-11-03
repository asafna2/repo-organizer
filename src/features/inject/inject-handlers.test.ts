// T7.09: the content script asks the background for its context (the token's login, the
// language and the injection settings), hides or shows its own page, and reports missing anchors.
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

describe('inject/context', () => {
  it('gives the login of the token, the language and the settings', async () => {
    expect(await ask(router(), githubSender('/example-org/toolkit'), 'inject/context', {})).toEqual(
      {
        success: true,
        data: { viewerLogin: 'example-user', locale: 'he', settings: DEFAULT_INJECT_SETTINGS },
      },
    );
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
    const stars = githubSender('/example-user?tab=stars&page=2');

    const hidden = await ask(router(), stars, 'inject/hidePage', { hidden: true });
    const shown = await ask(router(), stars, 'inject/hidePage', { hidden: false });

    expect(hidden).toMatchObject({
      success: true,
      data: { settings: { hiddenPages: ['stars:example-user'] } },
    });
    expect(shown).toMatchObject({ success: true, data: { settings: { hiddenPages: [] } } });
  });

  it('refuses a page without a surface', async () => {
    expect(
      await ask(router(), githubSender('/settings/profile'), 'inject/hidePage', { hidden: true }),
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
