// @vitest-environment jsdom
// T7.04: every anchor of the injection is found by the repository href, never by a class, and a
// missing anchor gives null (or nothing) without throwing. The fixtures are anonymous public
// captures (tests/fixtures/github-dom), pending the logged-in captures of T7.02.
import { describe, expect, it } from 'vitest';
import { githubDomDocument } from '../../../tests/fixtures/github-dom';
import {
  findListSlot,
  findMainContent,
  findPanelSlot,
  findRepoCards,
  findRepoTitle,
  repoOfHref,
} from './selectors';

function names(root: ParentNode): readonly string[] {
  return findRepoCards(root).map((card) => card.fullName);
}

function withoutClasses(document: Document): Document {
  document.querySelectorAll('[class]').forEach((element) => {
    element.removeAttribute('class');
  });
  return document;
}

describe('findRepoCards on the fixtures', () => {
  it('finds each starred repository of the stars tab once, in page order', () => {
    expect(names(githubDomDocument('stars-tab'))).toEqual([
      'violet-org/boysenberry-repo',
      'example-user/Spoon-Knife',
      'example-user/Hello-World',
    ]);
  });

  it('finds the repositories of the repositories tab, not the repositories they fork', () => {
    const found = names(githubDomDocument('repos-tab'));

    expect(found).toHaveLength(6);
    expect(found.every((name) => name.startsWith('example-user/'))).toBe(true);
    expect(found).not.toContain('github-linguist/linguist');
  });

  it('finds the repositories of an organization repositories page', () => {
    const found = names(githubDomDocument('org-repositories'));

    expect(found).toHaveLength(6);
    expect(found.slice(0, 2)).toEqual(['example-org/codeql', 'example-org/advisory-database']);
  });

  it('gives the heading of each card as its mount point and the anchor inside it', () => {
    const [card] = findRepoCards(githubDomDocument('stars-tab'));

    expect(card?.heading.tagName).toBe('H3');
    expect(card?.heading.contains(card.anchor)).toBe(true);
    expect(card?.anchor.getAttribute('href')).toBe('/violet-org/boysenberry-repo');
  });

  it('finds the same cards with every class attribute removed', () => {
    for (const fixture of ['stars-tab', 'repos-tab', 'org-repositories'] as const) {
      expect(names(withoutClasses(githubDomDocument(fixture)))).toEqual(
        names(githubDomDocument(fixture)),
      );
    }
  });
});

describe('findRepoCards: what is not a card', () => {
  function cardsOf(html: string): readonly string[] {
    return names(new DOMParser().parseFromString(html, 'text/html').body);
  }

  it.each([
    ['a link outside a heading', '<p><a href="/example-org/toolkit">toolkit</a></p>'],
    ['a sub-page', '<h3><a href="/example-org/toolkit/stargazers">stars</a></h3>'],
    ['a reserved path', '<h3><a href="/topics/javascript">javascript</a></h3>'],
    ['a profile', '<h3><a href="/example-org">example-org</a></h3>'],
    ['another host', '<h3><a href="https://example.test/example-org/toolkit">x</a></h3>'],
    ['a query', '<h3><a href="/example-org/toolkit?tab=readme">x</a></h3>'],
    ['no href', '<h3><a>toolkit</a></h3>'],
  ])('skips %s', (_label, html) => {
    expect(cardsOf(html)).toEqual([]);
  });

  it('accepts an absolute github.com href and keeps one card per repository', () => {
    expect(
      cardsOf(
        '<h3><a href="https://github.com/example-org/toolkit">a</a></h3>' +
          '<h2><a href="/example-org/toolkit">again</a></h2><h4><a href="/example-org/other">b</a></h4>',
      ),
    ).toEqual(['example-org/toolkit', 'example-org/other']);
  });

  it('gives nothing for an empty page without throwing', () => {
    expect(findRepoCards(document.createElement('div'))).toEqual([]);
  });
});

describe('findRepoTitle on the repository page', () => {
  it('finds the title anchor, not the Code tab that links to the same place', () => {
    const page = githubDomDocument('repo-page');
    const title = findRepoTitle(page, 'example-user/Hello-World');

    expect(title?.tagName).toBe('A');
    expect(title?.getAttribute('aria-current')).toBeNull();
    expect(title?.closest('nav')).toBeNull();
    expect(title?.textContent.trim()).toBe('Hello-World');
  });

  it('matches the full name without case and works without classes', () => {
    expect(
      findRepoTitle(withoutClasses(githubDomDocument('repo-page')), 'EXAMPLE-USER/hello-world'),
    ).not.toBeNull();
  });

  it('gives null for another repository and for a page without the anchor', () => {
    expect(findRepoTitle(githubDomDocument('repo-page'), 'example-user/Spoon-Knife')).toBeNull();
    expect(findRepoTitle(githubDomDocument('stars-tab'), 'example-user/Hello-World')).toBeNull();
    expect(findRepoTitle(document.createElement('div'), 'example-user/Hello-World')).toBeNull();
  });
});

describe('findMainContent and repoOfHref', () => {
  it('gives the main element, or null without one', () => {
    expect(findMainContent(githubDomDocument('org-repositories'))?.tagName).toBe('MAIN');
    expect(findMainContent(document.createElement('div'))).toBeNull();
  });

  it('reads a repository from a relative or github.com href only', () => {
    expect(repoOfHref('/example-org/toolkit')).toBe('example-org/toolkit');
    expect(repoOfHref('https://github.com/example-org/toolkit/')).toBe('example-org/toolkit');
    expect(repoOfHref('//example.test/example-org/toolkit')).toBeNull();
    expect(repoOfHref('/example-org/toolkit#readme')).toBeNull();
    expect(repoOfHref(null)).toBeNull();
    expect(repoOfHref('http://[')).toBeNull();
  });
});

describe('findListSlot and findPanelSlot (T7.08)', () => {
  it('puts the toolbar of a list page before the list that holds every card', () => {
    for (const fixture of ['stars-tab', 'repos-tab'] as const) {
      const cards = findRepoCards(githubDomDocument(fixture));
      const slot = findListSlot(cards);

      expect(cards.every((card) => slot?.contains(card.heading) === true)).toBe(true);
      expect(slot?.matches('h1, h2, h3, h4')).toBe(false);
    }
  });

  it('uses the heading of the only card, and gives null without cards', () => {
    const [card] = findRepoCards(githubDomDocument('stars-tab'));

    expect(card === undefined ? null : findListSlot([card])).toBe(card?.heading);
    expect(findListSlot([])).toBeNull();
  });

  // Code review M3: a host inside GitHub's React root breaks its hydration, so the panel goes
  // before that root (or the turbo-frame), outside the DOM React manages.
  it('puts the panel of a repository page before the React root that holds its title', () => {
    const title = findRepoTitle(githubDomDocument('repo-page'), 'example-user/Hello-World');
    const slot = title === null ? null : findPanelSlot(title);

    expect(slot?.anchor.tagName).toBe('REACT-APP');
    expect(slot?.placement).toBe('before');
    expect(title !== null && slot?.anchor.contains(title) === true).toBe(true);
  });

  function titleIn(markup: string): HTMLAnchorElement {
    const anchor = new DOMParser().parseFromString(markup, 'text/html').querySelector('a');
    if (anchor === null) {
      throw new Error('The markup has no title anchor.');
    }
    return anchor;
  }

  it('falls back to the turbo-frame, then after the header, then after the title', () => {
    const framed = titleIn('<turbo-frame><header><a href="/o/r">r</a></header></turbo-frame>');
    const headed = titleIn('<header><strong><a href="/o/r">r</a></strong></header>');
    const bare = titleIn('<a href="/example-org/toolkit">toolkit</a>');

    expect(findPanelSlot(framed)).toEqual({
      anchor: framed.closest('turbo-frame'),
      placement: 'before',
    });
    expect(findPanelSlot(headed)).toEqual({ anchor: headed.closest('header'), placement: 'after' });
    expect(findPanelSlot(bare)).toEqual({ anchor: bare, placement: 'after' });
  });
});
