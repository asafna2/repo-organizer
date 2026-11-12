// Every DOM anchor of the injection, in one file (T7.04, PRD Phase 7 step 2). Anchors are found by
// the repository `href` and by element types (headings, `main`, microdata), never by GitHub's
// class names, which change often. A missing anchor gives null or an empty list and never throws:
// the page then stays as it is, and the caller records a diagnostics entry (inject-settings.ts).
import { repoOfPageUrl, sameFullName } from './page-detect';

const GITHUB = 'https://github.com';
const HEADINGS = 'h1, h2, h3, h4';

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

/**
 * The title anchor of the repository page of `fullName`: the link in the repository name
 * (microdata `itemprop="name"`, or a `strong` around it), never a navigation tab; null if none.
 */
export function findRepoTitle(root: ParentNode, fullName: string): HTMLAnchorElement | null {
  const candidates = Array.from(root.querySelectorAll<HTMLAnchorElement>('a[href]')).filter(
    (anchor) =>
      linksTo(anchor, fullName) &&
      anchor.closest('nav') === null &&
      !anchor.hasAttribute('aria-current'),
  );
  return (
    candidates.find((anchor) => anchor.closest('[itemprop~="name"]') !== null) ??
    candidates.find((anchor) => anchor.parentElement?.tagName === 'STRONG') ??
    null
  );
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

/**
 * Where the panel of a repository page goes. Code review M3: never inside GitHub's React root (a
 * host there breaks its hydration, and the subtree may be rendered again), so before the
 * `react-app` or the `turbo-frame` that holds the title anchor; only without them after the header
 * that holds it, else the title's heading or microdata name, else the anchor itself.
 */
export function findPanelSlot(title: HTMLAnchorElement): PanelSlot {
  const outside = title.closest('react-app') ?? title.closest('turbo-frame');
  if (outside !== null) {
    return { anchor: outside, placement: 'before' };
  }
  const anchor =
    title.closest('header') ??
    title.closest(HEADINGS) ??
    title.closest('[itemprop~="name"]') ??
    title;
  return { anchor, placement: 'after' };
}

/** Where the panel of the repository page of `fullName` goes; null without its title. */
export function findRepoPanelSlot(root: ParentNode, fullName: string): PanelSlot | null {
  const title = findRepoTitle(root, fullName);
  return title === null ? null : findPanelSlot(title);
}
