// GitHub's shape of an `owner/name`, for the messages to and from github.com pages. The owner
// follows GitHub's login rule, in ASCII only. Security review LOW-3 (D63): the repository name of a
// link the extension draws is 1 to 100 of [A-Za-z0-9._-], never "." or "..", so the address needs
// no escaping and building it never throws (encodeURIComponent throws on a lone surrogate); a name of
// any other shape is sent without its link and drawn as plain text. The content script imports
// this file, so it must not reach the database schemas (content-script-closure.test.ts).
import { z } from 'zod';

/**
 * GitHub's login rule: 1 to 39 ASCII letters, digits and single hyphens, no hyphen at either end.
 * Security review LOW-1: both cases are spelled out, as an `i` flag with `u` lets U+017F and U+212A
 * match [a-z] by case folding.
 */
export const loginSchema = z
  .string()
  .max(39)
  .regex(/^[A-Za-z\d](?:[A-Za-z\d]|-(?=[A-Za-z\d])){0,38}$/u);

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
