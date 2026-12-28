// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { en } from '@/shared/i18n/en';
import { he } from '@/shared/i18n/he';
import { createLogger } from '@/shared/logger';
import { trackEarly, type EarlyAnswer, type EarlyRequest } from '@/shared/messaging/early-request';
import { startPopup } from './popup-start';

// Review P-M1 (2026-11-12): the popup's first script asks for the tab, then loads the main part.
// When that part does not load (a missing or broken chunk), or throws as it starts (no #root), the
// frame skeleton would stay forever with nothing to read: the popup says so in the language of the
// page instead, with the one message its first script carries, logs the failure by the error's
// name, and leaves no rejection unhandled.

const ANSWER: EarlyAnswer = { delivered: true, answer: { success: true, data: {} } };

/** The page as popup.html has it: a language, and #root holding the frame skeleton. */
function page(lang: string, withRoot = true): void {
  document.documentElement.setAttribute('lang', lang);
  const root = document.createElement('div');
  root.setAttribute('id', 'root');
  root.append(document.createElement('div'));
  document.body.replaceChildren(...(withRoot ? [root] : []));
}

function failing(error: Error) {
  return () => Promise.reject(error);
}

beforeEach(() => {
  page('he');
});

describe('startPopup', () => {
  it('asks for the tab first, then mounts the main part with that ask', async () => {
    let order: readonly string[] = [];
    const ask = vi.fn(() => {
      order = [...order, 'ask'];
      return Promise.resolve(ANSWER);
    });
    const mountPopup = vi.fn<(tab: EarlyRequest) => void>(() => {
      order = [...order, 'mount'];
    });

    await startPopup({
      ask,
      loadMain: () => {
        order = [...order, 'load'];
        return Promise.resolve({ mountPopup });
      },
    });

    expect(order).toEqual(['ask', 'load', 'mount']);
    expect(await mountPopup.mock.calls[0]?.[0].answer).toEqual(ANSWER);
    expect(document.querySelector('[role="alert"]')).toBeNull();
  });

  it.each([
    ['he', he['popup.loadFailed']],
    ['en', en['popup.loadFailed']],
  ])(
    'says in "%s" that the window did not load when its main part does not',
    async (lang, says) => {
      page(lang);
      const log = createLogger({ dev: false });
      const report = vi.fn();
      const loadMain = failing(new TypeError('Failed to fetch dynamically imported module'));

      await expect(
        startPopup({ ask: () => Promise.resolve(ANSWER), loadMain, logger: log, report }),
      ).resolves.toBeUndefined();

      const root = document.getElementById('root');
      expect(root?.children).toHaveLength(1);
      const alert = root?.querySelector('[role="alert"]');
      expect(alert?.textContent).toBe(says);
      expect(log.entries()).toEqual([
        expect.objectContaining({
          level: 'error',
          context: { error: 'TypeError', message: 'Failed to fetch dynamically imported module' },
        }),
      ]);
    },
  );

  // Code review P2-L2: a production build keeps no log after the popup closes, so the failure goes
  // to the browser too (the Errors list of chrome://extensions, with its stack); the log keeps the
  // error's name and its message, without the query or the fragment of an address in it.
  it('hands the failure to the browser, and logs its message without an address query', async () => {
    const log = createLogger({ dev: false });
    const report = vi.fn();
    const error = new TypeError(
      'Failed to fetch dynamically imported module: ' +
        'chrome-extension://abcdef/chunks/mount-1a2b.js?v=3&access=secret#part (see https://example.com/x?y=1)',
    );

    await startPopup({
      ask: () => Promise.resolve(ANSWER),
      loadMain: failing(error),
      logger: log,
      report,
    });

    expect(report).toHaveBeenCalledExactlyOnceWith(error);
    expect(log.entries()[0]?.context).toEqual({
      error: 'TypeError',
      message:
        'Failed to fetch dynamically imported module: ' +
        'chrome-extension://abcdef/chunks/mount-1a2b.js (see https://example.com/x',
    });
  });

  it('says so in the page when the main part throws as it starts, without #root', async () => {
    page('he', false);
    const mountPopup = () => {
      throw new Error('The popup page has no #root element.');
    };
    const log = createLogger({ dev: false });
    const report = vi.fn();

    await startPopup({
      ask: () => Promise.resolve(ANSWER),
      loadMain: () => Promise.resolve({ mountPopup }),
      logger: log,
      report,
    });

    expect(document.body.querySelector('[role="alert"]')?.textContent).toBe(he['popup.loadFailed']);
    expect(log.entries()).toHaveLength(1);
    expect(report).toHaveBeenCalledOnce();
  });

  it('speaks the default language when the page names another, and logs a thrown non-error', async () => {
    page('fr');
    const log = createLogger({ dev: false });

    await startPopup({
      ask: () => Promise.resolve(ANSWER),
      // eslint-disable-next-line @typescript-eslint/prefer-promise-reject-errors -- not an Error.
      loadMain: () => Promise.reject('broken'),
      logger: log,
      report: vi.fn(),
    });

    expect(document.querySelector('[role="alert"]')?.textContent).toBe(en['popup.loadFailed']);
    expect(log.entries()[0]?.context).toEqual({ error: 'string', message: '' });
  });
});

describe('trackEarly', () => {
  it('gives the answer at once once it has come, and nothing before', async () => {
    let land: (answer: EarlyAnswer) => void = () => undefined;
    const request = trackEarly(
      new Promise<EarlyAnswer>((resolve) => {
        land = resolve;
      }),
    );
    expect(request.settled()).toBeUndefined();

    land(ANSWER);
    await request.answer;

    expect(request.settled()).toEqual(ANSWER);
  });
});
