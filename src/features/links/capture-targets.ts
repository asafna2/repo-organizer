// The destinations a tab capture offers (T7.17, FR-17, Capture.dc.html): the repositories of the
// library (active, and starred, owned or saved; a gone repository takes no new link here),
// searched by any part of `owner/name`. With no text the newest starred or saved come first: the
// extension keeps no record of which repositories were opened, so this stands in for the
// design's "opened recently". A captured github.com page of a library repository (its own page
// or any page under it) is picked at once. Pure functions over the RepoViews of the page. UI
// review L11: the library is ranked once (each date parsed once), and a query only filters it.
import type { RepoView } from '@/features/search/repo-view';

export const CAPTURE_REPO_LIMIT = 8;

const GITHUB_HOST = 'github.com';

export function libraryReposOf(views: readonly RepoView[]): readonly RepoView[] {
  return views.filter(
    (view) =>
      view.status === 'active' &&
      (view.sources.starred || view.sources.owned || view.sources.saved),
  );
}

/** When it joined the library as the user sees it: the star, else the save; 0 when neither. */
function joinedAt(view: RepoView): number {
  const times = [view.starredAt, view.savedAt].flatMap((iso) =>
    iso === null ? [] : [Date.parse(iso)],
  );
  return times.length === 0 ? 0 : Math.max(...times);
}

/** A library repository with what its ranking needs, worked out once (UI review L11). */
export interface RankedRepo {
  readonly view: RepoView;
  /** The lower-case `owner/name` a query is matched against. */
  readonly key: string;
}

/** The library newest first (joinedAt, then the name), each date parsed once. */
export function rankLibrary(library: readonly RepoView[]): readonly RankedRepo[] {
  return library
    .map((view) => ({ view, key: view.fullName.toLowerCase(), joined: joinedAt(view) }))
    .toSorted((a, b) => b.joined - a.joined || a.view.fullName.localeCompare(b.view.fullName))
    .map(({ view, key }) => ({ view, key }));
}

/** The first CAPTURE_REPO_LIMIT ranked repositories that match `query`. */
export function repoOptionsFrom(ranked: readonly RankedRepo[], query: string): readonly RepoView[] {
  const needle = query.trim().toLowerCase();
  const matches = needle === '' ? ranked : ranked.filter((entry) => entry.key.includes(needle));
  return matches.slice(0, CAPTURE_REPO_LIMIT).map((entry) => entry.view);
}

/** The repositories to offer for `query`, at most CAPTURE_REPO_LIMIT of them. */
export function captureRepoOptions(
  library: readonly RepoView[],
  query: string,
): readonly RepoView[] {
  return repoOptionsFrom(rankLibrary(library), query);
}

/** The `owner/name` of a github.com URL, from its first two path segments; null otherwise. */
function githubFullNameOf(url: string): string | null {
  if (!URL.canParse(url)) {
    return null;
  }
  const parsed = new URL(url);
  const [owner, name] = parsed.pathname.split('/').filter((segment) => segment !== '');
  return parsed.hostname === GITHUB_HOST && owner !== undefined && name !== undefined
    ? `${owner}/${name}`.toLowerCase()
    : null;
}

/** The library repository a captured github.com page belongs to, or null. */
export function pageRepoIdOf(url: string, library: readonly RepoView[]): number | null {
  const fullName = githubFullNameOf(url);
  if (fullName === null) {
    return null;
  }
  return library.find((view) => view.fullName.toLowerCase() === fullName)?.id ?? null;
}
