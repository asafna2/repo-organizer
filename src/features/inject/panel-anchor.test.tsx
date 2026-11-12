// Code review M3 (2026-11-12): once the panel of a repository page is mounted, it keeps its anchor
// while that anchor is in the page and drawn, so the render after an edit never rebuilds it (open
// details and half-typed forms survive) when another copy of the title has become the drawn one.
// Only an anchor that left the page, or that the page hides, is picked again.
import { act, fireEvent, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  libraryStateOf,
  servicesOf,
  summaryOf,
  type SendMock,
} from '../../../tests/support/inject-ui';
import { createInjectionApp, type InjectionApp } from './injection-app';
import { createMounter, type MountedPiece, type Mounter } from './mount';
import type { PageChange } from './nav-observer';
import type { GitHubPage } from './page-detect';

const PAGE = {
  kind: 'repo-page',
  owner: 'example-org',
  repo: 'toolkit',
  fullName: 'example-org/toolkit',
} as const satisfies GitHubPage;
const LINK =
  '<div itemprop="name"><strong><a href="/example-org/toolkit">toolkit</a></strong></div>';
const ANSWERS: Readonly<Record<string, unknown>> = {
  'inject/context': {
    viewerLogin: 'example-user',
    locale: 'en',
    enabled: true,
    surfaces: { 'stars-tab': true, 'repos-tab': true, 'repo-page': true, 'owner-page': true },
    hiddenHere: false,
  },
  'annotations/state': libraryStateOf(),
  'annotations/get': { annotation: { ...summaryOf(), note: null } },
  'links/listByOwner': { links: [] },
};

function send(): SendMock {
  return vi.fn((type: string) => Promise.resolve({ success: true, data: ANSWERS[type] }));
}

/** A page with two copies of the title: one in a header, one in GitHub's React root. */
function twoTitles(): Document {
  const markup =
    `<main><header id="copy">${LINK}</header><turbo-frame><div>` +
    `<react-app><header>${LINK}</header></react-app></div></turbo-frame></main>`;
  const parsed = new DOMParser().parseFromString(markup, 'text/html');
  document.body.replaceWith(document.importNode(parsed.body, true));
  return document;
}

function recording(doc: Document) {
  const inner = createMounter({ sheet: new CSSStyleSheet(), document: doc });
  let last: MountedPiece | null = null;
  const mounter: Mounter = {
    ...inner,
    mount: (spec, node) => {
      last = inner.mount(spec, node);
      return last;
    },
  };
  return { mounter, piece: () => last };
}

async function render(app: InjectionApp, change: PageChange): Promise<void> {
  await act(async () => {
    app.handlers['repo-page']?.(PAGE, change);
    await app.settled();
  });
}

/** Makes `element` drawn, or not, as Chromium would say. */
function drawn(element: Element | null, shown: boolean): void {
  if (element === null) {
    throw new Error('No element.');
  }
  // eslint-disable-next-line functional/immutable-data -- jsdom has no checkVisibility to spy on.
  Object.defineProperty(element, 'checkVisibility', { value: () => shown, configurable: true });
  vi.spyOn(element, 'getBoundingClientRect').mockReturnValue(
    shown ? new DOMRect(0, 0, 120, 24) : new DOMRect(0, 0, 0, 0),
  );
}

async function started() {
  const doc = twoTitles();
  const { mounter, piece } = recording(doc);
  const app = await createInjectionApp({
    services: servicesOf(send()),
    document: doc,
    mounter,
    watchColorMode: () => () => undefined,
  });
  if (app === null) {
    throw new Error('The injection did not start.');
  }
  await render(app, 'navigation');
  return { doc, app, piece };
}

function panelHost(doc: Document): Element | null {
  return doc.querySelector('[data-repo-organizer="panel"]');
}

afterEach(() => {
  vi.restoreAllMocks();
  document.body.replaceChildren();
});

describe('the anchor of a mounted panel', () => {
  it('stays while it is drawn, so open details survive the render after an edit', async () => {
    const { doc, app, piece } = await started();
    const host = panelHost(doc);
    expect(host?.previousElementSibling?.id).toBe('copy');
    const shadow = piece()?.shadow;
    const toggle = shadow?.querySelector('button[aria-expanded]');
    act(() => {
      fireEvent.click(toggle ?? document.body);
    });
    await waitFor(() => {
      expect(shadow?.querySelector('textarea')).not.toBeNull();
    });
    const field = shadow?.querySelector('textarea');

    // The copy in the React root becomes the drawn one, the header copy's link does not.
    const [headerLink, rootLink] = Array.from(doc.querySelectorAll('a'));
    drawn(headerLink ?? null, false);
    drawn(rootLink ?? null, true);
    // New content at the same URL renders again through the same slot as an edit's refresh.
    await render(app, 'content');

    expect(panelHost(doc)).toBe(host);
    expect(shadow?.querySelector('textarea')).toBe(field);
  });

  it('is picked again once it left the page', async () => {
    const { doc, app } = await started();
    const host = panelHost(doc);

    doc.getElementById('copy')?.remove();
    await render(app, 'content');

    expect(panelHost(doc)).not.toBe(host);
    expect(panelHost(doc)?.nextElementSibling?.tagName).toBe('REACT-APP');
  });

  it('is picked again once the page hides it', async () => {
    const { doc, app } = await started();
    const host = panelHost(doc);

    // Chromium says the header and the link in it are both hidden; jsdom must be told so.
    drawn(doc.getElementById('copy'), false);
    drawn(doc.querySelector('#copy a'), false);
    await render(app, 'content');

    expect(panelHost(doc)).not.toBe(host);
    expect(panelHost(doc)?.nextElementSibling?.tagName).toBe('REACT-APP');
  });
});
