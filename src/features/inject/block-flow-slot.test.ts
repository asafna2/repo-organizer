// @vitest-environment jsdom
// Try-out 2026-11-12, logged in: on the user's logged-in repository page the panel was in the page
// but had no width, and so had the toolbar of the logged-in stars tab. GitHub's logged-in layouts
// put the title's header, and the starred list, in flex rows, where an item takes the size of its
// content, and the size container of a piece's frame gives it none. A slot beside a box in a flex
// or grid row climbs to the nearest box in block flow and goes before it. Computed styles need a
// document with a view, so these synthetic pages, modeled on GitHub's logged-in layouts of 2026-11,
// live in jsdom's own document.
import { afterEach, describe, expect, it } from 'vitest';
import { findRepoCards, findRepoPanelSlot, findToolbarSlot } from './selectors';

const FULL_NAME = 'example-org/toolkit';

const TITLE =
  '<div id="repo-title-component"><div style="display: flex">' +
  '<div itemprop="name" title="toolkit"><strong><a href="/example-org/toolkit">toolkit</a></strong>' +
  '</div></div></div>';

/** GitHub's logged-in repository page: no React root element, the header in a flex row. */
function loggedInRepoPage(rowStyle = 'display: flex; flex-wrap: wrap'): string {
  return (
    `<main><div id="layout"><div id="row" style="${rowStyle}"><header id="header">${TITLE}` +
    '</header><div id="content" style="flex: 1 1 100%"></div></div></div></main>'
  );
}

function card(name: string): string {
  return `<div><h3><a href="/example-org/${name}">${name}</a></h3><p>A repository.</p></div>`;
}

const CARDS = `${card('toolkit')}${card('atlas')}`;

function livePage(markup: string): Document {
  document.body.replaceChildren(document.createRange().createContextualFragment(markup));
  return document;
}

function byId(page: Document, id: string): Element {
  const element = page.getElementById(id);
  if (element === null) {
    throw new Error(`The page has no #${id}.`);
  }
  return element;
}

afterEach(() => {
  document.body.replaceChildren();
  document.body.removeAttribute('style');
});

describe('the panel slot of a repository page in flex and grid rows', () => {
  it('goes before the flex row that holds the title header', () => {
    const page = livePage(loggedInRepoPage());
    const slot = findRepoPanelSlot(page, FULL_NAME);

    expect(slot?.anchor).toBe(byId(page, 'row'));
    expect(slot?.placement).toBe('before');
  });

  it('climbs every flex or grid row up to a box in block flow', () => {
    const page = livePage(
      '<main><div id="grid" style="display: grid"><div id="row" style="display: inline-flex">' +
        `<header>${TITLE}</header></div></div></main>`,
    );
    const slot = findRepoPanelSlot(page, FULL_NAME);

    expect(slot?.anchor).toBe(byId(page, 'grid'));
    expect(slot?.placement).toBe('before');
  });

  it('stays after a header in block flow', () => {
    const page = livePage(loggedInRepoPage('display: block'));
    const slot = findRepoPanelSlot(page, FULL_NAME);

    expect(slot?.anchor).toBe(byId(page, 'header'));
    expect(slot?.placement).toBe('after');
  });

  it('stays before a React root in block flow, as on the anonymous page', () => {
    const page = livePage(
      '<main><div id="content"><react-app id="app"><div style="display: flex">' +
        `<header>${TITLE}</header></div></react-app></div></main>`,
    );
    const slot = findRepoPanelSlot(page, FULL_NAME);

    expect(slot?.anchor).toBe(byId(page, 'app'));
    expect(slot?.placement).toBe('before');
  });

  it('never climbs past the body, whatever the body lays out', () => {
    document.body.setAttribute('style', 'display: flex');
    const page = livePage(`<header id="header">${TITLE}</header>`);
    const slot = findRepoPanelSlot(page, FULL_NAME);

    expect(slot?.anchor).toBe(byId(page, 'header'));
    expect(slot?.placement).toBe('after');
  });

  it('keeps the slot as found in a page without a view, which has no computed styles', () => {
    const page = new DOMParser().parseFromString(loggedInRepoPage(), 'text/html');
    const slot = findRepoPanelSlot(page, FULL_NAME);

    expect(slot?.anchor).toBe(page.getElementById('header'));
    expect(slot?.placement).toBe('after');
  });
});

describe('the toolbar slot of a list page', () => {
  it('goes before the flex row that holds the list, as on the logged-in stars tab', () => {
    const page = livePage(
      '<main><turbo-frame id="frame"><div id="row" style="display: flex">' +
        `<div id="list">${CARDS}</div></div></turbo-frame></main>`,
    );
    const slot = findToolbarSlot(findRepoCards(page));

    expect(slot?.anchor).toBe(byId(page, 'row'));
    expect(slot?.placement).toBe('before');
  });

  it('stays before a list in block flow, as on the repositories tab', () => {
    const page = livePage(`<main><div id="list">${CARDS}</div></main>`);
    const slot = findToolbarSlot(findRepoCards(page));

    expect(slot?.anchor).toBe(byId(page, 'list'));
    expect(slot?.placement).toBe('before');
  });

  it('gives null without cards', () => {
    expect(findToolbarSlot([])).toBeNull();
  });
});
