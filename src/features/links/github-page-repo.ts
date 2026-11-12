// Try-out 2026-11-12 (D58): the repository of a github.com page, for the popup's quick save and
// for the capture's page repository: any page under github.com/<owner>/<repo>. The rules for an
// owner and a name are the content script's (page-detect.ts: GitHub's own first segments, such as
// /settings or /orgs, are never an owner), reached through its repository page, `/owner/repo`.
// Pure URL logic; nothing is fetched.
import { repoOfPageUrl } from '@/features/inject/page-detect';

export interface GitHubPageRepo {
  readonly owner: string;
  readonly name: string;
  readonly fullName: string;
}

const GITHUB_ORIGIN = 'https://github.com';

export function githubRepoOf(url: string): GitHubPageRepo | null {
  if (!URL.canParse(url)) {
    return null;
  }
  const parsed = new URL(url);
  const [owner, name] = parsed.pathname.split('/').filter((segment) => segment !== '');
  if (parsed.origin !== GITHUB_ORIGIN || owner === undefined || name === undefined) {
    return null;
  }
  const repo = repoOfPageUrl(`${GITHUB_ORIGIN}/${owner}/${name}`);
  return repo === null ? null : { owner: repo.owner, name: repo.repo, fullName: repo.fullName };
}
