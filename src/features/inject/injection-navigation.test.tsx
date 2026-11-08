// @vitest-environment jsdom
// @vitest-environment-options { "url": "https://github.com/" }
// Code review H1, M1, M2 through the real observer and router (startInjection) on the live test
// page. H1: GitHub's DOM lands after the URL changed, or changes without a URL change; the page
// renders again and reports a missing anchor only when it is still missing on the recheck. M1: an
// answer that lands after the person left a page never renders that page again. M2: a navigation
// asks for the summaries again, a re-render of the same page does not.
import { act, fireEvent } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeSend, servicesOf, summaryOf, type SendMock } from '../../../tests/support/inject-ui';
import {
  buttonIn,
  hostsOf,
  recordingMounter,
  swapBody,
  type RecordingMounter,
} from '../../../tests/support/inject-page';
import { startInjection } from './inject-router';
import { REPORT_AFTER_MS, createInjectionApp, type InjectionApp } from './injection-app';
import { NAV_SETTLE_MS } from './nav-observer';

const CONTEXT = {
  viewerLogin: 'example-user',
  locale: 'en',
  enabled: true,
  surfaces: { 'stars-tab': true, 'repos-tab': true, 'repo-page': true, 'owner-page': true },
  hiddenHere: false,
};
const HELLO = summaryOf({ fullName: 'example-user/Hello-World' });
const ANSWERS = {
  'inject/context': CONTEXT,
  'inject/diagnostic': { recorded: true },
  'annotations/byFullNames': {
    items: [summaryOf({ fullName: 'violet-org/boysenberry-repo' }), HELLO],
  },
  'annotations/get': { annotation: { ...HELLO, note: 'Old note' } },
  'links/listByOwner': { links: [] },
};

interface Running {
  readonly app: InjectionApp;
  readonly send: SendMock;
  readonly pieces: RecordingMounter;
}

let stops: readonly (() => void)[] = [];

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
  window.history.replaceState({}, '', '/example-user');
  const overview = document.createElement('main');
  overview.append('Overview');
  document.body.replaceChildren(overview);
});

afterEach(() => {
  stops.forEach((stop) => {
    stop();
  });
  stops = [];
  vi.useRealTimers();
  document.body.replaceChildren();
});

/** Lets `ms` pass on the fake clock, then waits for the latest render. */
async function pass(running: Running, ms: number): Promise<void> {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
    await running.app.settled();
  });
}

async function begin(send: SendMock = fakeSend(ANSWERS)): Promise<Running> {
  const pieces = recordingMounter();
  const app = await createInjectionApp({
    services: servicesOf(send),
    mounter: pieces.mounter,
    watchColorMode: () => () => undefined,
  });
  if (app === null) {
    throw new Error('The injection did not start.');
  }
  stops = [
    startInjection({ handlers: app.handlers, viewerLogin: app.viewerLogin, stale: app.stale }),
    app.stop,
  ];
  const running = { app, send, pieces };
  await pass(running, NAV_SETTLE_MS);
  return running;
}

/** A soft navigation: the URL changes, then a progress bar appears (a DOM change). */
async function navigate(running: Running, path: string): Promise<void> {
  window.history.pushState({}, '', path);
  document.body.append(document.createElement('div'));
  await pass(running, NAV_SETTLE_MS);
}

function sent(send: SendMock, type: string): readonly unknown[] {
  return send.mock.calls.filter(([each]) => each === type).map(([, payload]) => payload);
}

describe('the injection on a page whose content arrives late (code review H1)', () => {
  it('renders the stars tab once its list lands after the URL changed, with no diagnostic', async () => {
    const running = await begin();
    await navigate(running, '/example-user?tab=stars');
    await pass(running, 200 - NAV_SETTLE_MS);
    expect(hostsOf('badge')).toEqual([]);

    swapBody('stars-tab');
    await pass(running, NAV_SETTLE_MS);
    await pass(running, REPORT_AFTER_MS);

    expect(hostsOf('badge')).toHaveLength(2);
    expect(hostsOf('toolbar')).toHaveLength(1);
    expect(sent(running.send, 'inject/diagnostic')).toEqual([]);
  });

  it('brings back a badge GitHub removed without a URL change', async () => {
    window.history.replaceState({}, '', '/example-user?tab=stars');
    swapBody('stars-tab');
    const running = await begin();
    expect(hostsOf('badge')).toHaveLength(2);

    hostsOf('badge')[0]?.remove();
    await pass(running, NAV_SETTLE_MS);

    expect(hostsOf('badge')).toHaveLength(2);
    expect(sent(running.send, 'annotations/byFullNames')).toHaveLength(1);
  });

  it('reports a list that is still missing on the recheck, once', async () => {
    const running = await begin();
    await navigate(running, '/example-user?tab=stars');
    expect(sent(running.send, 'inject/diagnostic')).toEqual([]);

    await pass(running, REPORT_AFTER_MS);
    document.body.append(document.createElement('p'));
    await pass(running, NAV_SETTLE_MS);

    expect(sent(running.send, 'inject/diagnostic')).toEqual([
      { surface: 'stars-tab', reason: 'missing-anchor', anchor: 'repo-cards' },
    ]);
  });
});

describe('a re-render while the context of a new page is on its way', () => {
  // A stale piece of the old page asks for a `content` render before the context of the new page
  // arrives; that render must wait for it, never paint the new page with the old page's switches.
  it('paints the new page with its own context, here hidden', async () => {
    window.history.replaceState({}, '', '/example-user?tab=stars');
    swapBody('stars-tab');
    const base = fakeSend(ANSWERS);
    let contexts = 0;
    let release: (answer: unknown) => void = () => undefined;
    const send: SendMock = vi.fn((type: string, payload: unknown) => {
      contexts += type === 'inject/context' ? 1 : 0;
      return type === 'inject/context' && contexts === 3
        ? new Promise((resolve) => {
            release = resolve;
          })
        : base(type, payload);
    });
    const running = await begin(send);
    expect(hostsOf('badge')).toHaveLength(2);

    const tick = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));
    window.history.pushState({}, '', '/example-user?tab=repositories');
    swapBody('repos-tab');
    await tick(NAV_SETTLE_MS);
    document.body.append(document.createElement('div'));
    await tick(NAV_SETTLE_MS);
    release({ success: true, data: { ...CONTEXT, hiddenHere: true } });
    await pass(running, 0);

    expect(hostsOf().map((host) => host.getAttribute('data-repo-organizer'))).toEqual(['show']);
  });
});

describe('the injection across navigations (code review M1, M2)', () => {
  it('asks for the summaries again after a navigation', async () => {
    window.history.replaceState({}, '', '/example-user?tab=stars');
    swapBody('stars-tab');
    const running = await begin();

    await navigate(running, '/example-user?tab=stars&page=2');

    expect(sent(running.send, 'annotations/byFullNames')).toHaveLength(2);
  });

  it('drops a panel answer that lands after the person left the repository page', async () => {
    window.history.replaceState({}, '', '/example-user/Hello-World');
    swapBody('repo-page');
    const base = fakeSend(ANSWERS);
    let release: (answer: unknown) => void = () => undefined;
    const send: SendMock = vi.fn((type: string, payload: unknown) =>
      type === 'annotations/update'
        ? new Promise((resolve) => {
            release = resolve;
          })
        : base(type, payload),
    );
    const running = await begin(send);
    const shadow = () => running.pieces.piece('panel:example-user/hello-world')?.shadow;
    fireEvent.click(buttonIn(shadow(), 'Show details'));
    await pass(running, 0);
    fireEvent.change(shadow()?.querySelector('textarea') ?? document.body, {
      target: { value: 'New note' },
    });
    fireEvent.click(buttonIn(shadow(), 'Save'));

    window.history.pushState({}, '', '/example-user?tab=stars');
    swapBody('stars-tab');
    await pass(running, NAV_SETTLE_MS);
    release({ success: true, data: { annotation: { ...HELLO, note: 'New note' } } });
    await pass(running, NAV_SETTLE_MS);

    expect(hostsOf('panel')).toEqual([]);
    expect(hostsOf('badge')).toHaveLength(2);
    expect(sent(running.send, 'inject/diagnostic')).toEqual([]);
  });
});
