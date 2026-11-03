// Which github.com page the content script is on (T7.03, T7.21). Stub: specified by
// page-detect.test.ts.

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

export const detectPage: (url: string, viewerLogin: string | null) => GitHubPage = () => OTHER;
export const isGitHubLogin: (login: string) => boolean = () => false;
export const isRepoName: (name: string) => boolean = () => false;
export const sameFullName: (left: string, right: string) => boolean = () => false;
export const repoOfPageUrl: (url: string | undefined) => PageRepo | null = () => null;
export const ownerOfPageUrl: (
  url: string | undefined,
  viewerLogin: string | null,
) => string | null = () => null;
export const pageKeyOf: (page: GitHubPage) => string | null = () => null;
