// The dashboard routes a github.com page may open through `dashboard/open` (security review L4):
// the library, the due view and the settings, the import of an owner (T7.23: the picker and its
// confirmation live in the dashboard, so the injected button only opens this route), and the
// details of a repository (review M3: where the panel sends the user to delete a note, a link or a
// saved state). A route is rebuilt from its validated parts, so nothing else of the page's text
// reaches the dashboard. `#/capture` is not on the list: no injected surface captures a tab, and
// opening it from a page could take a pending context menu capture. Extension pages keep the
// general `DASHBOARD_ROUTE` rule.
import type { DashboardRoute } from '@/shared/navigation/open-dashboard';
import { isGitHubLogin, repoOfPageUrl } from './page-detect';

const FIXED_ROUTES = ['#/', '#/due', '#/settings'] as const satisfies readonly DashboardRoute[];
const OWNER_IMPORT_PREFIX = '#/owner-import/';
const REPO_PREFIX = '#/repo/';
const PLAIN_FULL_NAME = /^[\w.-]{1,39}\/[\w.-]{1,100}$/u;

/** The import route of the owner `login` (T7.23). */
export function ownerImportRoute(login: string): DashboardRoute {
  return `#/owner-import/${login}`;
}

/** The details route of the repository `owner/name` (M3: deletions happen there). */
export function repoRoute(fullName: string): DashboardRoute {
  return `#/repo/${fullName}`;
}

function ownerImportOf(login: string): DashboardRoute | null {
  return isGitHubLogin(login) ? ownerImportRoute(login) : null;
}

function repoOf(fullName: string): DashboardRoute | null {
  if (!PLAIN_FULL_NAME.test(fullName)) {
    return null;
  }
  const repo = repoOfPageUrl(`https://github.com/${fullName}`);
  return repo === null ? null : repoRoute(repo.fullName);
}

/** The route when a github.com page may open it, else null. */
export function contentDashboardRoute(route: string): DashboardRoute | null {
  const fixed = FIXED_ROUTES.find((candidate) => candidate === route);
  if (fixed !== undefined) {
    return fixed;
  }
  if (route.startsWith(OWNER_IMPORT_PREFIX)) {
    return ownerImportOf(route.slice(OWNER_IMPORT_PREFIX.length));
  }
  return route.startsWith(REPO_PREFIX) ? repoOf(route.slice(REPO_PREFIX.length)) : null;
}
