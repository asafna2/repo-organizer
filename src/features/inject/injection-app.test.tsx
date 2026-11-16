// T7.08, T7.09, T7.15, T7.27 on the github.com fixtures: the content script asks for its context,
// mounts one badge after the heading of each library card of the viewer's stars tab (one batched
// request for the page), a toolbar before the list, the panel after the header of a repository
// page and the toolbar at the start of an owner page. Rendering again duplicates nothing. "Hide"
// removes everything at once and leaves only "Show"; a switched-off surface shows nothing; a
// missing anchor leaves the page as it is and is reported once.
import { act, fireEvent, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { githubDomDocument, type GitHubDomFixture } from '../../../tests/fixtures/github-dom';
import { servicesOf, summaryOf, type SendMock } from '../../../tests/support/inject-ui';
import { REPORT_AFTER_MS, createInjectionApp, type InjectionApp } from './injection-app';
import { HOST_ATTRIBUTE, createMounter, type MountedPiece, type Mounter } from './mount';
import type { PageChange } from './nav-observer';
import type { GitHubPage } from './page-detect';

const CONTEXT = {
  viewerLogin: 'example-user',
  locale: 'en',
  enabled: true,
  surfaces: { 'stars-tab': true, 'repos-tab': true, 'repo-page': true, 'owner-page': true },
  hiddenHere: false,
};
const STARS: GitHubPage = { kind: 'stars-tab', owner: 'example-user' };

function sendWith(answers: Readonly<Record<string, unknown>>): SendMock {
  return vi.fn((type: string) =>
    Promise.resolve(
      Object.hasOwn(answers, type)
        ? { success: true, data: answers[type] }
        : { success: false, error: 'errors.messaging.failed' },
    ),
  );
}

const ANSWERS = {
  'inject/context': CONTEXT,
  'inject/diagnostic': { recorded: true },
  'inject/hidePage': { hiddenHere: true },
  'annotations/byFullNames': {
    items: [
      summaryOf({
        fullName: 'violet-org/boysenberry-repo',
        tags: [{ id: 't1', name: 'tools', color: 'sky' }],
      }),
      summaryOf({
        fullName: 'example-user/Spoon-Knife',
        sources: { starred: false, owned: false, saved: true },
      }),
    ],
  },
};

interface Started {
  readonly app: InjectionApp;
  readonly doc: Document;
  readonly send: SendMock;
  readonly piece: (key: string) => MountedPiece | undefined;
}

function recording(doc: Document): { readonly mounter: Mounter; readonly piece: Started['piece'] } {
  const inner = createMounter({ sheet: new CSSStyleSheet(), document: doc });
  let pieces: ReadonlyMap<string, MountedPiece> = new Map();
  const mounter: Mounter = {
    ...inner,
    mount: (spec, node) => {
      const piece = inner.mount(spec, node);
      pieces = new Map([...pieces, [spec.key, piece]]);
      return piece;
    },
  };
  return { mounter, piece: (key) => pieces.get(key) };
}

async function start(
  fixture: GitHubDomFixture | Document,
  answers: Readonly<Record<string, unknown>> = ANSWERS,
  onMissing = false,
): Promise<Started> {
  const doc = typeof fixture === 'string' ? githubDomDocument(fixture) : fixture;
  const send = sendWith(answers);
  const { mounter, piece } = recording(doc);
  const app = await createInjectionApp({
    services: servicesOf(send),
    document: doc,
    mounter,
    watchColorMode: (_onMode, deps) => {
      if (onMissing) {
        deps.onMissing?.();
      }
      return () => undefined;
    },
  });
  if (app === null) {
    throw new Error('The injection did not start.');
  }
  return { app, doc, send, piece };
}

async function show(
  started: Started,
  page: GitHubPage,
  change: PageChange = 'navigation',
): Promise<void> {
  const handler = started.app.handlers[page.kind] as
    ((page: GitHubPage, change: PageChange) => void) | undefined;
  await act(async () => {
    handler?.(page, change);
    await started.app.settled();
  });
}

/** The fixture as the live page of the test window, where events can be fired. */
function livePage(fixture: GitHubDomFixture): Document {
  document.body.replaceWith(document.importNode(githubDomDocument(fixture).body, true));
  return document;
}

function hosts(doc: Document, kind?: string): readonly HTMLElement[] {
  const selector = kind === undefined ? `[${HOST_ATTRIBUTE}]` : `[${HOST_ATTRIBUTE}="${kind}"]`;
  return Array.from(doc.querySelectorAll<HTMLElement>(selector));
}

afterEach(() => {
  document.body.replaceChildren();
});

function typesSent(send: SendMock): readonly string[] {
  return send.mock.calls.map(([type]) => type);
}

describe('createInjectionApp on the stars tab', () => {
  it('mounts a badge after the heading of each starred card and a toolbar before the list', async () => {
    const started = await start('stars-tab');
    await show(started, STARS);

    const [badge] = hosts(started.doc, 'badge');
    expect(hosts(started.doc, 'badge')).toHaveLength(1);
    expect(badge?.previousElementSibling?.textContent).toContain('boysenberry-repo');
    expect(started.piece('badge:violet-org/boysenberry-repo')?.shadow.textContent).toContain(
      'tools',
    );
    const [toolbar] = hosts(started.doc, 'toolbar');
    expect(toolbar?.nextElementSibling?.querySelectorAll('h3').length).toBeGreaterThanOrEqual(3);
    expect(
      typesSent(started.send).filter((type) => type === 'annotations/byFullNames'),
    ).toHaveLength(1);
    expect(started.send).toHaveBeenCalledWith('annotations/byFullNames', {
      fullNames: [
        'violet-org/boysenberry-repo',
        'example-user/Spoon-Knife',
        'example-user/Hello-World',
      ],
    });
  });

  it('renders the same page again without a second badge or toolbar', async () => {
    const started = await start('stars-tab');
    await show(started, STARS);
    await show(started, STARS);

    expect(hosts(started.doc, 'badge')).toHaveLength(1);
    expect(hosts(started.doc, 'toolbar')).toHaveLength(1);
  });

  it('keeps the viewer login and the page key out of the page', async () => {
    const started = await start('stars-tab');
    await show(started, STARS);

    const attributes = hosts(started.doc).flatMap((host) =>
      host.getAttributeNames().map((name) => `${name}=${host.getAttribute(name) ?? ''}`),
    );
    expect(attributes.join(' ')).not.toMatch(/example-user|stars:/u);
  });

  it('hides everything at once, sends the key of the page shown, and shows it again', async () => {
    const started = await start(livePage('stars-tab'));
    await show(started, STARS);
    const hide = started
      .piece('toolbar')
      ?.shadow.querySelector('button[aria-label="Hide Repo Organizer on this page"]');

    await act(async () => {
      fireEvent.click(hide ?? started.doc.body);
      await vi.waitFor(() => {
        expect(hosts(started.doc, 'show')).toHaveLength(1);
      });
    });

    expect(started.send).toHaveBeenCalledWith('inject/hidePage', {
      hidden: true,
      pageKey: 'stars:example-user',
    });
    expect(hosts(started.doc).map((host) => host.getAttribute(HOST_ATTRIBUTE))).toEqual(['show']);
    const again = started.piece('show')?.shadow.querySelector('button');
    await act(async () => {
      fireEvent.click(again ?? started.doc.body);
      await vi.waitFor(() => {
        expect(hosts(started.doc, 'badge')).toHaveLength(1);
      });
      await started.app.settled();
    });
    expect(started.send).toHaveBeenCalledWith('inject/hidePage', {
      hidden: false,
      pageKey: 'stars:example-user',
    });
  });

  it('shows only the Show button on a page the person hid', async () => {
    const started = await start('stars-tab', {
      ...ANSWERS,
      'inject/context': { ...CONTEXT, hiddenHere: true },
    });
    await show(started, STARS);

    expect(hosts(started.doc).map((host) => host.getAttribute(HOST_ATTRIBUTE))).toEqual(['show']);
    expect(typesSent(started.send)).not.toContain('annotations/byFullNames');
  });

  it('shows nothing when the injection is off for the surface or everywhere', async () => {
    const off = { ...CONTEXT, surfaces: { ...CONTEXT.surfaces, 'stars-tab': false } };
    const surfaceOff = await start('stars-tab', { ...ANSWERS, 'inject/context': off });
    await show(surfaceOff, STARS);
    const allOff = await start('stars-tab', {
      ...ANSWERS,
      'inject/context': { ...CONTEXT, enabled: false },
    });
    await show(allOff, STARS);

    expect(hosts(surfaceOff.doc)).toEqual([]);
    expect(hosts(allOff.doc)).toEqual([]);
  });
});

describe('createInjectionApp on a page without its anchors', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  /** Code review H1: a missing anchor is reported only when the recheck still misses it. */
  async function recheck(started: Started): Promise<void> {
    await act(async () => {
      await vi.advanceTimersByTimeAsync(REPORT_AFTER_MS);
      await started.app.settled();
    });
  }

  it('leaves the page as it is and reports the missing list once, on the recheck', async () => {
    const doc = new DOMParser().parseFromString('<main><p>No cards here</p></main>', 'text/html');
    const before = doc.body.innerHTML;
    const started = await start(doc);
    await show(started, STARS);
    expect(typesSent(started.send)).not.toContain('inject/diagnostic');
    await recheck(started);
    await show(started, STARS, 'content');

    expect(doc.body.innerHTML).toBe(before);
    const reports = started.send.mock.calls.filter(([type]) => type === 'inject/diagnostic');
    expect(reports.map(([, payload]) => payload)).toEqual([
      { surface: 'stars-tab', reason: 'missing-anchor', anchor: 'repo-cards' },
    ]);
  });

  it('reports a missing title on a repository page and a missing color mode', async () => {
    const doc = new DOMParser().parseFromString('<main></main>', 'text/html');
    const started = await start(doc, ANSWERS, true);
    await show(started, {
      kind: 'repo-page',
      owner: 'example-org',
      repo: 'toolkit',
      fullName: 'example-org/toolkit',
    });
    await recheck(started);

    expect(started.send).toHaveBeenCalledWith('inject/diagnostic', {
      surface: 'repo-page',
      reason: 'missing-anchor',
      anchor: 'repo-title',
    });
    expect(started.send).toHaveBeenCalledWith('inject/diagnostic', {
      surface: 'any',
      reason: 'missing-color-mode',
      anchor: 'html-color-mode',
    });
  });
});

describe('createInjectionApp on the other surfaces', () => {
  // Round 3, D56 (it reverses UI security review L-3): the closed panel asks for its library state
  // only (annotations/state), never for a summary or the details until the person opens it.
  it('mounts the panel of a repository page before the React root of its title', async () => {
    const started = await start('repo-page', {
      ...ANSWERS,
      'annotations/byFullNames': { items: [summaryOf({ fullName: 'example-user/Hello-World' })] },
    });
    await show(started, {
      kind: 'repo-page',
      owner: 'example-user',
      repo: 'Hello-World',
      fullName: 'example-user/Hello-World',
    });

    const [panel] = hosts(started.doc, 'panel');
    expect(panel?.nextElementSibling?.tagName).toBe('REACT-APP');
    expect(typesSent(started.send)).not.toContain('annotations/byFullNames');
    expect(typesSent(started.send)).not.toContain('annotations/get');
  });

  it('puts the toolbar of an owner page at the start of main, with its import', async () => {
    const started = await start('org-repositories');
    await show(started, { kind: 'owner-page', owner: 'example-org', route: 'org-repositories' });

    const [toolbar] = hosts(started.doc, 'toolbar');
    expect(started.doc.querySelector('main')?.firstElementChild).toBe(toolbar);
    expect(started.piece('toolbar')?.shadow.textContent).toContain('example-org');
  });

  it('removes everything on a page without a surface', async () => {
    const started = await start('stars-tab');
    await show(started, STARS);
    act(() => {
      started.app.handlers.other?.({ kind: 'other' }, 'navigation');
    });

    expect(hosts(started.doc)).toEqual([]);
  });

  it('does not start when the background does not answer', async () => {
    const app = await createInjectionApp({
      services: servicesOf(sendWith({})),
      document: githubDomDocument('stars-tab'),
      watchColorMode: () => () => undefined,
      // The asks again are injection-start.test.tsx's; here they need no wait.
      wait: () => Promise.resolve(),
    });

    expect(app).toBeNull();
  });
});

describe('createInjectionApp after a change in the panel', () => {
  const HELLO = summaryOf({ fullName: 'example-user/Hello-World' });
  const PAGE: GitHubPage = {
    kind: 'repo-page',
    owner: 'example-user',
    repo: 'Hello-World',
    fullName: 'example-user/Hello-World',
  };

  function buttonNamed(root: ShadowRoot | undefined, text: string): HTMLElement {
    const button = Array.from(root?.querySelectorAll('button') ?? []).find(
      (each) => each.textContent.trim() === text,
    );
    if (button === undefined) {
      throw new Error(`No button "${text}" in the panel.`);
    }
    return button;
  }

  it('renders the page again and keeps the panel open with the saved note', async () => {
    const started = await start(livePage('repo-page'), {
      ...ANSWERS,
      'annotations/byFullNames': { items: [HELLO] },
      'annotations/get': { annotation: { ...HELLO, note: 'Old note' } },
      'links/listByOwner': { links: [] },
      'annotations/update': { annotation: { ...HELLO, note: 'New note' } },
    });
    await show(started, PAGE);
    const shadow = () => started.piece('panel:example-user/hello-world')?.shadow;

    fireEvent.click(buttonNamed(shadow(), 'Show details'));
    await waitFor(() => {
      expect(shadow()?.querySelector('textarea')).not.toBeNull();
    });
    fireEvent.change(shadow()?.querySelector('textarea') ?? started.doc.body, {
      target: { value: 'New note' },
    });
    fireEvent.click(buttonNamed(shadow(), 'Save'));
    await waitFor(() => {
      const asked = typesSent(started.send).filter((type) => type === 'inject/context');
      expect(asked).toHaveLength(3);
    });
    await act(() => started.app.settled());

    expect(hosts(started.doc, 'panel')).toHaveLength(1);
    expect(shadow()?.querySelector('textarea')?.value).toBe('New note');
    expect(shadow()?.textContent).toContain('Hide details');
    expect(typesSent(started.send)).not.toContain('annotations/byFullNames');
  });
});
