// Every DOM anchor of the injection in one file (T7.04). Stub: specified by selectors.test.ts.

export interface RepoCard {
  readonly fullName: string;
  readonly anchor: HTMLAnchorElement;
  readonly heading: HTMLElement;
}

export const repoOfHref: (href: string | null) => string | null = () => null;
export const findRepoCards: (root: ParentNode) => readonly RepoCard[] = () => [];
export const findRepoTitle: (root: ParentNode, fullName: string) => HTMLAnchorElement | null = () =>
  null;
export const findMainContent: (root: ParentNode) => HTMLElement | null = () => null;
