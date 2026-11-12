// @vitest-environment jsdom
// Try-out 2026-11-12: on the user's logged-in repository page nothing of the extension showed,
// while the anonymous page worked. Where the panel goes is found once, for the panel and for the
// "Show" button of a hidden page: the title link, else GitHub's title component (its name need not
// be a link), and of several copies the one the page draws (a hidden copy of the header is
// skipped). The markup is synthetic, modeled on GitHub's title component of 2026-11.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { githubDomDocument } from '../../../tests/fixtures/github-dom';
import { findPanelSlot, findRepoPanelSlot, findRepoTitle } from './selectors';

const FULL_NAME = 'example-org/toolkit';

function pageOf(markup: string): Document {
  return new DOMParser().parseFromString(markup, 'text/html');
}

function titleComponent(name: string): string {
  return (
    '<div id="repo-title-component"><div class="d-flex flex-items-center f3 text-normal">' +
    `<div itemprop="name" data-testid="repo-name-wrapper" title="toolkit">${name}</div>` +
    '<span data-testid="repo-visibility-label">Public</span></div></div>'
  );
}

const LINK = '<strong><a href="/example-org/toolkit">toolkit</a></strong>';
/** A title link as GitHub marks it up: in the microdata name, so it ranks like any other copy. */
const NAMED_LINK = `<div itemprop="name">${LINK}</div>`;

/** GitHub's repository content: a turbo-frame, its content, a React root, the title's header. */
function repoContent(title: string): string {
  return (
    '<turbo-frame id="repo-content-turbo-frame"><div id="repo-content-pjax-container">' +
    `<react-app app-name="code-view"><header>${title}</header></react-app></div></turbo-frame>`
  );
}

/** The classic header outside the React root, as a copy the page hides. */
const HIDDEN_CLASSIC_HEADER = `<div id="repository-container-header" hidden><strong itemprop="name"><a href="/example-org/toolkit">toolkit</a></strong></div>`;

/** Makes `element` drawn (or not) as Chromium would say, with a size when drawn. */
function drawn(element: Element | null | undefined, shown: boolean): void {
  if (element === null || element === undefined) {
    throw new Error('No element to draw.');
  }
  // eslint-disable-next-line functional/immutable-data -- jsdom has no checkVisibility to spy on.
  Object.defineProperty(element, 'checkVisibility', { value: () => shown });
  vi.spyOn(element, 'getBoundingClientRect').mockReturnValue(
    shown ? new DOMRect(0, 0, 120, 24) : new DOMRect(0, 0, 0, 0),
  );
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('findRepoPanelSlot', () => {
  it('finds the slot of the title link on the fixture, before the React root', () => {
    const page = githubDomDocument('repo-page');
    const title = findRepoTitle(page, 'example-user/Hello-World');
    const slot = findRepoPanelSlot(page, 'example-user/Hello-World');

    expect(slot?.anchor.tagName).toBe('REACT-APP');
    expect(slot?.placement).toBe('before');
    expect(title === null ? null : findPanelSlot(title)).toEqual(slot);
  });

  it('falls back to the title component when the name in it is no link', () => {
    const page = pageOf(`<main>${repoContent(titleComponent('<strong>toolkit</strong>'))}</main>`);

    expect(findRepoTitle(page, FULL_NAME)).toBeNull();
    const slot = findRepoPanelSlot(page, FULL_NAME);
    expect(slot?.anchor.tagName).toBe('REACT-APP');
    expect(slot?.placement).toBe('before');
  });

  it('places the panel after the header of a title component outside a React root', () => {
    const page = pageOf(`<main><header>${titleComponent('toolkit')}</header></main>`);

    expect(findRepoPanelSlot(page, FULL_NAME)).toEqual({
      anchor: page.querySelector('header'),
      placement: 'after',
    });
  });

  it('gives null on a page with neither a title link nor a title component', () => {
    expect(findRepoPanelSlot(githubDomDocument('stars-tab'), FULL_NAME)).toBeNull();
    expect(findRepoPanelSlot(pageOf('<main><h1>toolkit</h1></main>'), FULL_NAME)).toBeNull();
  });
});

describe('findRepoPanelSlot with copies of the title', () => {
  it('skips the title link of a header copy the page hides', () => {
    const page = pageOf(
      `<main>${HIDDEN_CLASSIC_HEADER}${repoContent(titleComponent(LINK))}</main>`,
    );

    expect(findRepoTitle(page, FULL_NAME)?.closest('react-app')).not.toBeNull();
    expect(findRepoPanelSlot(page, FULL_NAME)?.anchor.tagName).toBe('REACT-APP');
  });

  it('takes the title the page draws, whatever comes first in the document', () => {
    const page = pageOf(
      `<main><header>${NAMED_LINK}</header>${repoContent(titleComponent(LINK))}</main>`,
    );
    const [first, second] = Array.from(page.querySelectorAll('a'));
    drawn(first, false);
    drawn(second, true);

    expect(findRepoTitle(page, FULL_NAME)).toBe(second);
    expect(findRepoPanelSlot(page, FULL_NAME)?.anchor.tagName).toBe('REACT-APP');
  });

  it('takes a drawn title component over a title link the page does not draw', () => {
    const page = pageOf(`<main><header>${LINK}</header>${repoContent(titleComponent('x'))}</main>`);
    drawn(page.querySelector('a'), false);
    drawn(page.querySelector('#repo-title-component'), true);

    expect(findRepoPanelSlot(page, FULL_NAME)?.anchor.tagName).toBe('REACT-APP');
  });

  it('keeps the first title when the page draws none (before layout, or without one)', () => {
    const page = pageOf(
      `<main><header>${NAMED_LINK}</header>${repoContent(titleComponent(LINK))}</main>`,
    );

    expect(findRepoTitle(page, FULL_NAME)).toBe(page.querySelector('a'));
    expect(findRepoPanelSlot(page, FULL_NAME)).toEqual({
      anchor: page.querySelector('header'),
      placement: 'after',
    });
  });

  it('takes the drawn one of two title components with the same id', () => {
    const page = pageOf(
      `<main><header id="first">${titleComponent('a')}</header>${repoContent(titleComponent('b'))}</main>`,
    );
    const [first, second] = Array.from(page.querySelectorAll('[id="repo-title-component"]'));
    drawn(first, false);
    drawn(second, true);

    expect(findRepoPanelSlot(page, FULL_NAME)?.anchor.tagName).toBe('REACT-APP');
  });
});

// Security review R5-L2: a title component anchors the panel only when it names the repository of
// the URL: by its microdata name (its title, or its text) and, when it names an owner (an avatar
// or an owner link), by that owner too, in any case.
describe('findRepoPanelSlot and the repository the title component names', () => {
  function component(name: string, owner = ''): string {
    const avatar = owner === '' ? '' : `<img data-component="Avatar" alt="${owner}" src="">`;
    return (
      `<div id="repo-title-component"><div class="d-flex">${avatar}` +
      `<div itemprop="name" title="${name}"><strong>${name}</strong></div></div></div>`
    );
  }

  it('takes a component that names the repository, in any case', () => {
    const page = pageOf(`<main>${repoContent(component('ToolKit', 'Example-Org'))}</main>`);

    expect(findRepoPanelSlot(page, FULL_NAME)?.anchor.tagName).toBe('REACT-APP');
  });

  it('leaves a component that names another repository', () => {
    const page = pageOf(`<main>${repoContent(component('other-repo', 'example-org'))}</main>`);

    expect(findRepoPanelSlot(page, FULL_NAME)).toBeNull();
  });

  it('leaves a component whose avatar names another owner', () => {
    const page = pageOf(`<main>${repoContent(component('toolkit', 'someone-else'))}</main>`);

    expect(findRepoPanelSlot(page, FULL_NAME)).toBeNull();
  });

  it('takes the component that names the repository when another comes first', () => {
    const page = pageOf(
      `<main><header>${component('stale-repo')}</header>${repoContent(component('toolkit'))}</main>`,
    );

    expect(findRepoPanelSlot(page, FULL_NAME)?.anchor.tagName).toBe('REACT-APP');
  });
});

// Code review L1: a copy hidden by `visibility` or by its opacity, or a 1px copy for screen
// readers, is not drawn either.
describe('firstDrawn and the copies a page hides with styles', () => {
  /** A copy Chromium draws unless asked about `visibility` and opacity. */
  function hiddenByStyle(element: Element | null): void {
    if (element === null) {
      throw new Error('No element to hide.');
    }
    // eslint-disable-next-line functional/immutable-data -- jsdom has no checkVisibility to spy on.
    Object.defineProperty(element, 'checkVisibility', {
      value: (options?: { readonly visibilityProperty?: boolean }) =>
        options?.visibilityProperty !== true,
    });
    vi.spyOn(element, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 120, 24));
  }

  it('skips a copy hidden by visibility or opacity', () => {
    const page = pageOf(`<main><header>${NAMED_LINK}</header>${repoContent(NAMED_LINK)}</main>`);
    const [first, second] = Array.from(page.querySelectorAll('a'));
    hiddenByStyle(first ?? null);
    drawn(second, true);

    expect(findRepoTitle(page, FULL_NAME)).toBe(second);
  });

  it('skips a copy of a single pixel', () => {
    const page = pageOf(`<main><header>${NAMED_LINK}</header>${repoContent(NAMED_LINK)}</main>`);
    const [first, second] = Array.from(page.querySelectorAll('a'));
    drawn(first, true);
    vi.spyOn(first as Element, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 1, 1));
    drawn(second, true);

    expect(findRepoTitle(page, FULL_NAME)).toBe(second);
  });
});
