// Which github.com page the content script is on (T7.03, T7.21, D26). Pure URL logic: the router
// of the content script and the background's per-repo consistency checks share it. The viewer's
// own stars and repositories tabs get badges; a repository page is exactly `/owner/repo` (its
// sub-pages are not, by decision); owner pages (FR-19) are `/owner`, `/owner?tab=repositories`
// and `/orgs/<org>/repositories`, never the viewer's own profile. Reserved first segments
// (`/settings`, `/topics`, ...) are never an owner. Logins compare without case, like GitHub.

export type OwnerRoute = 'profile' | 'repositories-tab' | 'org-repositories';

export interface PageRepo {
  readonly owner: string;
  readonly repo: string;
  readonly fullName: string;
}

export type GitHubPage =
  | { readonly kind: 'stars-tab'; readonly owner: string }
  | { readonly kind: 'repos-tab'; readonly owner: string }
  | ({ readonly kind: 'repo-page' } & PageRepo)
  | { readonly kind: 'owner-page'; readonly owner: string; readonly route: OwnerRoute }
  | { readonly kind: 'other' };

const OTHER: GitHubPage = { kind: 'other' };
const GITHUB_ORIGIN = 'https://github.com';

// PRD 3.2: letters, digits and single inner hyphens, at most 39 characters.
const LOGIN = /^[a-z\d](?:[a-z\d-]{0,37}[a-z\d])?$/i;
const REPO_NAME = /^[\w.-]{1,100}$/;

/** First path segments GitHub keeps for itself: never an owner (a partial list is safe). */
const RESERVED: ReadonlySet<string> = new Set([
  'about',
  'account',
  'apps',
  'blog',
  'codespaces',
  'collections',
  'contact',
  'copilot',
  'customer-stories',
  'dashboard',
  'discussions',
  'enterprise',
  'events',
  'explore',
  'features',
  'github-copilot',
  'home',
  'issues',
  'join',
  'login',
  'logout',
  'marketplace',
  'models',
  'new',
  'notifications',
  'organizations',
  'orgs',
  'password_reset',
  'pricing',
  'pulls',
  'readme',
  'search',
  'security',
  'sessions',
  'settings',
  'signup',
  'site',
  'solutions',
  'sponsors',
  'stars',
  'team',
  'topics',
  'trending',
  'users',
  'watching',
  // The popup's quick save, code review L2 (2026-11-12): more pages of GitHub's own.
  'advisories',
  'education',
  'enterprises',
  'git-guides',
  'mobile',
  'nonprofit',
  'open-source',
  'partners',
  'premium-support',
  'resources',
  'showcases',
  'user-attachments',
]);

export function isGitHubLogin(login: string): boolean {
  return LOGIN.test(login);
}

export function isRepoName(name: string): boolean {
  return REPO_NAME.test(name) && name !== '.' && name !== '..';
}

function isOwner(segment: string): boolean {
  return isGitHubLogin(segment) && !RESERVED.has(segment.toLowerCase());
}

export function sameFullName(left: string, right: string): boolean {
  return left.toLowerCase() === right.toLowerCase();
}

function sameLogin(login: string, viewerLogin: string | null): boolean {
  return viewerLogin !== null && login.toLowerCase() === viewerLogin.toLowerCase();
}

function parseGitHubUrl(url: string): URL | null {
  if (!URL.canParse(url)) {
    return null;
  }
  const parsed = new URL(url);
  return parsed.origin === GITHUB_ORIGIN ? parsed : null;
}

function segmentsOf(url: URL): readonly string[] {
  return url.pathname.split('/').filter((segment) => segment !== '');
}

function profilePage(owner: string, tab: string | null, viewerLogin: string | null): GitHubPage {
  const own = sameLogin(owner, viewerLogin);
  if (tab === 'stars') {
    return own ? { kind: 'stars-tab', owner } : OTHER;
  }
  if (tab === 'repositories') {
    return own
      ? { kind: 'repos-tab', owner }
      : { kind: 'owner-page', owner, route: 'repositories-tab' };
  }
  return tab === null && !own ? { kind: 'owner-page', owner, route: 'profile' } : OTHER;
}

function orgRepositoriesPage(segments: readonly string[]): GitHubPage {
  const [, org, section] = segments;
  return segments.length === 3 && org !== undefined && isOwner(org) && section === 'repositories'
    ? { kind: 'owner-page', owner: org, route: 'org-repositories' }
    : OTHER;
}

function repoPage(owner: string, repo: string): GitHubPage {
  return isOwner(owner) && isRepoName(repo)
    ? { kind: 'repo-page', owner, repo, fullName: `${owner}/${repo}` }
    : OTHER;
}

/** The page at `url`; `viewerLogin` is the token's account (auth.profile), null if unknown. */
export function detectPage(url: string, viewerLogin: string | null): GitHubPage {
  const parsed = parseGitHubUrl(url);
  if (parsed === null) {
    return OTHER;
  }
  const segments = segmentsOf(parsed);
  const [first, second] = segments;
  if (first === undefined) {
    return OTHER;
  }
  if (first.toLowerCase() === 'orgs') {
    return orgRepositoriesPage(segments);
  }
  if (segments.length === 1) {
    return isOwner(first) ? profilePage(first, parsed.searchParams.get('tab'), viewerLogin) : OTHER;
  }
  return segments.length === 2 && second !== undefined ? repoPage(first, second) : OTHER;
}

/** The repository of a repository page URL (a sender's), or null. */
export function repoOfPageUrl(url: string | undefined): PageRepo | null {
  const page = url === undefined ? OTHER : detectPage(url, null);
  return page.kind === 'repo-page'
    ? { owner: page.owner, repo: page.repo, fullName: page.fullName }
    : null;
}

/** The owner of an owner page URL (a sender's), never the viewer's own profile, or null. */
export function ownerOfPageUrl(url: string | undefined, viewerLogin: string | null): string | null {
  const page = url === undefined ? OTHER : detectPage(url, viewerLogin);
  return page.kind === 'owner-page' ? page.owner : null;
}

/** The key of the per-page hide (inject-settings.ts): surface and name, in lower case. */
export function pageKeyOf(page: GitHubPage): string | null {
  switch (page.kind) {
    case 'stars-tab':
      return `stars:${page.owner.toLowerCase()}`;
    case 'repos-tab':
      return `repos:${page.owner.toLowerCase()}`;
    case 'repo-page':
      return `repo:${page.fullName.toLowerCase()}`;
    case 'owner-page':
      return `owner:${page.owner.toLowerCase()}`;
    case 'other':
      return null;
  }
}
