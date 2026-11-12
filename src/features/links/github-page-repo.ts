export interface GitHubPageRepo {
  readonly owner: string;
  readonly name: string;
  readonly fullName: string;
}

export function githubRepoOf(url: string): GitHubPageRepo | null {
  return url === '' ? null : null;
}
