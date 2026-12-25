// The names GitHub gives accounts and repositories, for the requests that write (T3.25) and the
// input that names a repository (saved/repo-name-input.ts): a login has letters, digits and single
// inner hyphens, at most 39; a repository name has letters, digits, `.`, `_` and `-`, at most
// 100, and is never `.` or `..`, which would move a request path (review L3). The letters are ASCII
// only: both cases are spelled out, as an `i` flag with `u` lets U+017F and U+212A match [a-z] by
// case folding (security review LOW-1, D63).

export const LOGIN = /^[A-Za-z\d](?:[A-Za-z\d]|-(?=[A-Za-z\d])){0,38}$/u;
const REPO = /^[\w.-]{1,100}$/u;

export function isRepoName(name: string): boolean {
  return REPO.test(name) && name !== '.' && name !== '..';
}

/** `owner` and `name` of `owner/name` when both follow GitHub's rules; null otherwise. */
export function splitRepoFullName(
  fullName: string,
): { readonly owner: string; readonly name: string } | null {
  const parts = fullName.split('/');
  const [owner, name] = parts;
  if (parts.length !== 2 || owner === undefined || name === undefined) {
    return null;
  }
  return LOGIN.test(owner) && isRepoName(name) ? { owner, name } : null;
}
