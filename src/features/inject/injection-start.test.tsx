// Try-out 2026-11-12: on the user's repository page nothing of the extension showed. Two of the
// ways that could happen are closed here. The context is asked again a few times, with a growing
// wait, before the tab gives up (a service worker that is still starting answers nothing), and a
// repository page whose name is no link still gets its panel, or its "Show" button once hidden,
// from GitHub's title component.
import { act } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { libraryStateOf, servicesOf, type SendMock } from '../../../tests/support/inject-ui';
import {
  CONTEXT_ASK_TIMEOUT_MS,
  CONTEXT_RETRY_DELAYS_MS,
  createInjectionApp,
  type InjectionApp,
} from './injection-app';
import { HOST_ATTRIBUTE } from './mount';
import type { GitHubPage } from './page-detect';

const CONTEXT = {
  viewerLogin: 'example-user',
  locale: 'en',
  enabled: true,
  surfaces: { 'stars-tab': true, 'repos-tab': true, 'repo-page': true, 'owner-page': true },
  hiddenHere: false,
};
const STATE = libraryStateOf();
const PAGE: GitHubPage = {
  kind: 'repo-page',
  owner: 'example-org',
  repo: 'toolkit',
  fullName: 'example-org/toolkit',
};

/** A send whose `inject/context` fails `failures` times, then answers with `context`. */
function sendFailing(failures: number, context = CONTEXT): SendMock {
  let asked = 0;
  return vi.fn((type: string) => {
    if (type === 'inject/context') {
      asked += 1;
      return Promise.resolve(
        asked <= failures
          ? { success: false, error: 'errors.messaging.unavailable' }
          : { success: true, data: context },
      );
    }
    const data = type === 'annotations/state' ? STATE : { recorded: true };
    return Promise.resolve({ success: true, data });
  });
}

function contextCalls(send: SendMock): number {
  return send.mock.calls.filter(([type]) => type === 'inject/context').length;
}

/** The waits the start asked for, without waiting. */
function noWait(): {
  readonly wait: (ms: number) => Promise<void>;
  readonly waits: () => readonly number[];
} {
  let asked: readonly number[] = [];
  return {
    waits: () => asked,
    wait: (ms) => {
      asked = [...asked, ms];
      return Promise.resolve();
    },
  };
}

function startOn(doc: Document, send: SendMock, wait = noWait().wait) {
  return createInjectionApp({
    services: servicesOf(send),
    document: doc,
    watchColorMode: () => () => undefined,
    wait,
  });
}

afterEach(() => {
  document.body.replaceChildren();
});

describe('createInjectionApp asks for its context again', () => {
  it('starts once the background answers on a later try', async () => {
    const send = sendFailing(2);
    const { wait, waits } = noWait();

    const app = await startOn(document, send, wait);

    expect(app).not.toBeNull();
    expect(contextCalls(send)).toBe(3);
    expect(waits()).toEqual(CONTEXT_RETRY_DELAYS_MS.slice(0, 2));
  });

  // Code review L3: an ask whose answer never comes (a hung message port) is given up after its
  // own deadline, and asked again like a failed one.
  it('asks again when an ask gets no answer at all', async () => {
    let asked = 0;
    const send: SendMock = vi.fn((type: string) => {
      asked += type === 'inject/context' ? 1 : 0;
      return type === 'inject/context' && asked === 1
        ? new Promise<never>(() => undefined)
        : Promise.resolve({ success: true, data: type === 'inject/context' ? CONTEXT : STATE });
    });
    let deadlines: readonly number[] = [];

    const app = await createInjectionApp({
      services: servicesOf(send),
      document,
      watchColorMode: () => () => undefined,
      wait: noWait().wait,
      deadline: (ms) => {
        deadlines = [...deadlines, ms];
        return Promise.resolve();
      },
    });

    expect(app).not.toBeNull();
    expect(contextCalls(send)).toBe(2);
    expect(deadlines[0]).toBe(CONTEXT_ASK_TIMEOUT_MS);
    expect(CONTEXT_ASK_TIMEOUT_MS).toBeGreaterThanOrEqual(2000);
  });

  it('gives up after a bounded number of tries of about ten seconds in all', async () => {
    const send = sendFailing(Number.POSITIVE_INFINITY);
    const { wait, waits } = noWait();

    const app = await startOn(document, send, wait);

    expect(app).toBeNull();
    expect(contextCalls(send)).toBe(CONTEXT_RETRY_DELAYS_MS.length + 1);
    expect(waits()).toEqual([...CONTEXT_RETRY_DELAYS_MS]);
    const total = CONTEXT_RETRY_DELAYS_MS.reduce((sum, ms) => sum + ms, 0);
    expect(total).toBeGreaterThanOrEqual(8000);
    expect(total).toBeLessThanOrEqual(12_000);
  });

  it('waits on its own between tries when no wait is given', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout'] });
    try {
      const send = sendFailing(1);
      const started = createInjectionApp({
        services: servicesOf(send),
        document,
        watchColorMode: () => () => undefined,
      });
      await vi.advanceTimersByTimeAsync(CONTEXT_RETRY_DELAYS_MS[0] ?? 0);

      expect(await started).not.toBeNull();
      expect(contextCalls(send)).toBe(2);
    } finally {
      vi.useRealTimers();
    }
  });
});

/** A repository page whose title component names the repository without a link. */
function pageWithoutTitleLink(): Document {
  const markup =
    '<main><turbo-frame id="repo-content-turbo-frame"><div id="repo-content-pjax-container">' +
    '<react-app app-name="code-view"><header><div id="repo-title-component">' +
    '<div itemprop="name" title="toolkit"><strong>toolkit</strong></div></div></header>' +
    '</react-app></div></turbo-frame></main>';
  const parsed = new DOMParser().parseFromString(markup, 'text/html');
  document.body.replaceWith(document.importNode(parsed.body, true));
  return document;
}

async function render(app: InjectionApp | null): Promise<void> {
  if (app === null) {
    throw new Error('The injection did not start.');
  }
  await act(async () => {
    app.handlers['repo-page']?.(PAGE as Extract<GitHubPage, { kind: 'repo-page' }>, 'navigation');
    await app.settled();
  });
}

function hostKinds(doc: Document): readonly (string | null)[] {
  return Array.from(doc.querySelectorAll(`[${HOST_ATTRIBUTE}]`), (host) =>
    host.getAttribute(HOST_ATTRIBUTE),
  );
}

describe('the panel of a repository page whose name is no link', () => {
  it('mounts before the React root of the title component', async () => {
    const doc = pageWithoutTitleLink();
    const send = sendFailing(0);

    await render(await startOn(doc, send));

    expect(hostKinds(doc)).toEqual(['panel']);
    expect(doc.querySelector(`[${HOST_ATTRIBUTE}]`)?.nextElementSibling?.tagName).toBe('REACT-APP');
    expect(send.mock.calls.map(([type]) => type)).not.toContain('inject/diagnostic');
  });

  it('keeps the Show button of a hidden page in the same place', async () => {
    const doc = pageWithoutTitleLink();
    const send = sendFailing(0, { ...CONTEXT, hiddenHere: true });

    await render(await startOn(doc, send));

    expect(hostKinds(doc)).toEqual(['show']);
    expect(doc.querySelector(`[${HOST_ATTRIBUTE}]`)?.nextElementSibling?.tagName).toBe('REACT-APP');
  });
});
