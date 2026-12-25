// GitHub's shape of an `owner/name`, for the messages to and from github.com pages. The owner
// follows GitHub's login rule. Security review LOW-3 (D63): the repository name of a link the
// extension draws is 1 to 100 of [A-Za-z0-9._-], never "." or "..", so the address needs no
// escaping and building it never throws (encodeURIComponent throws on a lone surrogate); a name of
// any other shape is sent without its link and drawn as plain text. The content script imports
// this file, so it must not reach the database schemas (content-script-closure.test.ts).
import { z } from 'zod';

/** GitHub's login rule: 1 to 39 letters, digits and single hyphens, no hyphen at either end. */
export const loginSchema = z
  .string()
  .max(39)
  .regex(/^[a-z\d](?:[a-z\d]|-(?=[a-z\d])){0,38}$/iu);

const REPO_NAME = /^[A-Za-z0-9._-]{1,100}$/u;

/** Whether `value` is an `owner/name` of GitHub's shape. */
export function isGitHubFullName(value: string): boolean {
  const [owner, name, ...rest] = value.split('/');
  return (
    rest.length === 0 &&
    owner !== undefined &&
    name !== undefined &&
    loginSchema.safeParse(owner).success &&
    REPO_NAME.test(name) &&
    name !== '.' &&
    name !== '..'
  );
}

/** An `owner/name` of GitHub's shape. */
export const githubFullNameSchema = z.string().max(140).refine(isGitHubFullName);

/** The github.com address of a repository of GitHub's shape, or null for any other name. */
export function githubRepoAddress(fullName: string): string | null {
  return isGitHubFullName(fullName) ? `https://github.com/${fullName}` : null;
}
