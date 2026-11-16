// Every DOM anchor of the injection, in one file (T7.04, PRD Phase 7 step 2). Anchors are found by
// the repository `href` and by element types (headings, `main`, microdata), never by GitHub's
// class names, which change often; the one id is the title component of a repository page. A
// missing anchor gives null or an empty list and never throws: the page then stays as it is, and
// the caller records a diagnostics entry (inject-settings.ts).
import { repoOfPageUrl, sameFullName } from './page-detect';

const GITHUB = 'https://github.com';
const HEADINGS = 'h1, h2, h3, h4';
/** GitHub's title component of a repository page; an attribute match finds a duplicated id too. */
const TITLE_COMPONENT = '[id="repo-title-component"]';

/**
 * Hidden by the page: under a `hidden` element, or not drawn as Chromium tells, `visibility` and
 * opacity included (code review L1; both spellings of the options, as visibility.ts asks).
 */
function isHidden(element: Element): boolean {
  return (
    element.closest('[hidden]') !== null ||
    (typeof element.checkVisibility === 'function' &&
      !element.checkVisibility({
        opacityProperty: true,
        visibilityProperty: true,
        checkOpacity: true,
        checkVisibilityCSS: true,
      }))
  );
}

/** Larger than the single pixel of a copy kept for screen readers only (code review L1). */
function hasSize(element: Element): boolean {
  const { width, height } = element.getBoundingClientRect();
  return width > 1 && height > 1;
}

/** Code review M3: an anchor that is still in the page and that the page does not hide. */
export function isKept(anchor: Element): boolean {
  return anchor.isConnected && !isHidden(anchor);
}

/**
 * Try-out 2026-11-12: of several copies of an anchor, the first one the page draws, since a page
 * may hold a hidden copy of its header before the one on screen. A size counts only when some copy
 * has one: before its first layout a page has none, and the first copy that is not hidden stays.
 */
export function firstDrawn<T extends Element>(candidates: readonly T[]): T | null {
  const shown = candidates.filter((candidate) => !isHidden(candidate));
  return shown.find(hasSize) ?? shown[0] ?? candidates[0] ?? null;
}

export interface RepoCard {
  /** `owner/name` as the href spells it. */
  readonly fullName: string;
  readonly anchor: HTMLAnchorElement;
  /** The heading that holds the anchor: where the badges of the card go. */
  readonly heading: HTMLElement;
}

/**
 * The repository an href points at: exactly `/owner/repo` on github.com, with no query or hash;
 * null for sub-pages, reserved paths, profiles and other hosts.
 */
export function repoOfHref(href: string | null): string | null {
  if (href === null || !URL.canParse(href, GITHUB)) {
    return null;
  }
  const url = new URL(href, GITHUB);
  if (url.search !== '' || url.hash !== '') {
    return null;
  }
  return repoOfPageUrl(url.href)?.fullName ?? null;
}

function cardOf(anchor: HTMLAnchorElement): RepoCard | null {
  const fullName = repoOfHref(anchor.getAttribute('href'));
  const heading = anchor.closest<HTMLElement>(HEADINGS);
  return fullName === null || heading === null ? null : { fullName, anchor, heading };
}

/** The repository cards of a list page (stars or repositories tab): one per repository. */
export function findRepoCards(root: ParentNode): readonly RepoCard[] {
  const cards = Array.from(root.querySelectorAll<HTMLAnchorElement>('a[href]'), cardOf).filter(
    (card): card is RepoCard => card !== null,
  );
  return cards.filter(
    (card, index) =>
      cards.findIndex((other) => sameFullName(other.fullName, card.fullName)) === index,
  );
}

function linksTo(anchor: HTMLAnchorElement, fullName: string): boolean {
  const target = repoOfHref(anchor.getAttribute('href'));
  return target !== null && sameFullName(target, fullName);
}

/** The title links of `fullName`, those in the microdata name first, then those in a `strong`. */
function titleLinks(root: ParentNode, fullName: string): readonly HTMLAnchorElement[] {
  const candidates = Array.from(root.querySelectorAll<HTMLAnchorElement>('a[href]')).filter(
    (anchor) =>
      linksTo(anchor, fullName) &&
      anchor.closest('nav') === null &&
      !anchor.hasAttribute('aria-current'),
  );
  const named = candidates.filter((anchor) => anchor.closest('[itemprop~="name"]') !== null);
  const strong = candidates.filter(
    (anchor) => !named.includes(anchor) && anchor.parentElement?.tagName === 'STRONG',
  );
  return [...named, ...strong];
}

/**
 * The title anchor of the repository page of `fullName`: the link in the repository name
 * (microdata `itemprop="name"`, or a `strong` around it), never a navigation tab, and of several
 * the first one the page draws (`firstDrawn`); null if none.
 */
export function findRepoTitle(root: ParentNode, fullName: string): HTMLAnchorElement | null {
  return firstDrawn(titleLinks(root, fullName));
}

/** The page's `main` element: where an owner page's toolbar goes. */
export function findMainContent(root: ParentNode): HTMLElement | null {
  return root.querySelector<HTMLElement>('main');
}

/**
 * Where the toolbar of a list page goes (before this element): the lowest element that holds the
 * heading of every card, which is the list, or the heading of the only card; null without cards.
 */
export function findListSlot(cards: readonly RepoCard[]): Element | null {
  const [first, ...rest] = cards;
  if (first === undefined) {
    return null;
  }
  if (rest.length === 0) {
    return first.heading;
  }
  let list: Element | null = first.heading.parentElement;
  while (list !== null && !rest.every((card) => list?.contains(card.heading) === true)) {
    list = list.parentElement;
  }
  return list;
}

export interface PanelSlot {
  readonly anchor: Element;
  readonly placement: 'before' | 'after';
}

/** Whether `element` lays its children out as the items of a flex or grid row; not without a view. */
function laysOutItems(element: Element): boolean {
  const view = element.ownerDocument.defaultView;
  return view !== null && /flex|grid/u.test(view.getComputedStyle(element).display);
}

/**
 * Try-out 2026-11-12, logged in: a piece keeps its own size (D56) only in block flow. An item of a
 * flex or grid row takes the size of its content, and the size container of a piece's frame gives
 * it none: beside the header of GitHub's logged-in repository page, and before the list of the
 * logged-in stars tab, both in flex rows, the host had no width. So a slot whose box sits in such a
 * row climbs to the nearest box in block flow and goes before it; never past the body.
 */
function inBlockFlow(slot: PanelSlot): PanelSlot {
  const parent = slot.anchor.parentElement;
  return parent === null || parent === parent.ownerDocument.body || !laysOutItems(parent)
    ? slot
    : inBlockFlow({ anchor: parent, placement: 'before' });
}

/**
 * Where the toolbar of a list page goes, and the "Show" button of a hidden one: before the list
 * (findListSlot), in block flow.
 */
export function findToolbarSlot(cards: readonly RepoCard[]): PanelSlot | null {
  const list = findListSlot(cards);
  return list === null ? null : inBlockFlow({ anchor: list, placement: 'before' });
}

/**
 * Where the panel of a repository page goes. Code review M3: never inside GitHub's React root (a
 * host there breaks its hydration, and the subtree may be rendered again), so before the
 * `react-app` or the `turbo-frame` that holds the title anchor; only without them after the header
 * that holds it, else the title's heading or microdata name, else the anchor itself. Always in
 * block flow: GitHub's logged-in repository page has no `react-app` (its whole `main` is React's,
 * and the mounter puts back a host a render drops), and its header sits in a flex row, so the panel
 * goes before that row, above the title, where the anonymous page has it too.
 */
export function findPanelSlot(title: Element): PanelSlot {
  const outside = title.closest('react-app') ?? title.closest('turbo-frame');
  if (outside !== null) {
    return inBlockFlow({ anchor: outside, placement: 'before' });
  }
  const anchor =
    title.closest('header') ??
    title.closest(HEADINGS) ??
    title.closest('[itemprop~="name"]') ??
    title;
  return inBlockFlow({ anchor, placement: 'after' });
}

function sameText(a: string, b: string): boolean {
  return a.trim().toLowerCase() === b.toLowerCase();
}

/** The owner a title component names: its avatar's text, or a link to an owner page; or null. */
function ownerNamed(component: Element): string | null {
  const avatar = component.querySelector('img[alt]')?.getAttribute('alt');
  if (avatar !== undefined && avatar !== null && avatar.trim() !== '') {
    return avatar.trim().replace(/^@/u, '');
  }
  const link = Array.from(component.querySelectorAll('a[href]')).find((anchor) =>
    /^\/[^/?#]+\/?$/u.test(anchor.getAttribute('href') ?? ''),
  );
  return link === undefined ? null : (link.getAttribute('href') ?? '').replaceAll('/', '');
}

/**
 * Security review R5-L2: whether GitHub's title component names the repository `fullName`: its
 * microdata name (by its title or text) is the repository's name, and the owner it names, when it
 * names one, is the repository's owner; both in any case.
 */
function namesRepo(component: Element, fullName: string): boolean {
  const [owner = '', name = ''] = fullName.split('/');
  const names = Array.from(component.querySelectorAll('[itemprop~="name"]'));
  const named = names.some(
    (element) =>
      sameText(element.getAttribute('title') ?? '', name) || sameText(element.textContent, name),
  );
  const ownerOf = ownerNamed(component);
  return named && (ownerOf === null || sameText(ownerOf, owner));
}

/**
 * Where the panel of the repository page of `fullName` goes, and the "Show" button of a hidden
 * one: by the title link, else by GitHub's title component, whose name need not be a link (the
 * try-out of 2026-11-12: nothing showed on the user's logged-in page) but which must name the
 * repository (R5-L2). Of every copy the first the page draws; null with neither.
 */
export function findRepoPanelSlot(root: ParentNode, fullName: string): PanelSlot | null {
  const components = Array.from(root.querySelectorAll(TITLE_COMPONENT)).filter((component) =>
    namesRepo(component, fullName),
  );
  const title = firstDrawn<Element>([...titleLinks(root, fullName), ...components]);
  return title === null ? null : findPanelSlot(title);
}
