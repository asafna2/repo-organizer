// T3.26, FR-19: what the user types to save a repository, at the UI boundary (Zod): `owner/name`,
// or a link to any page of the repository on github.com (`https://github.com/owner/name/tree/x`,
// `github.com/owner/name`, with or without `.git`). Anything else is refused before any request:
// another host (also a lookalike such as `github.com.example.com`), another scheme, credentials, a
// port, a login GitHub would not allow (letters, digits and single inner hyphens, at most 39) or a
// repository name outside letters, digits, `.`, `_` and `-`.
import { z } from 'zod';

export interface RepoName {
  readonly owner: string;
  readonly name: string;
  /** `owner/name`. */
  readonly fullName: string;
}

const LOGIN = /^[a-z\d](?:[a-z\d]|-(?=[a-z\d])){0,38}$/iu;
const REPO = /^[\w.-]{1,100}$/u;
const SCHEME = /^[a-z][a-z\d+.-]*:\/\//iu;
const GITHUB_PREFIX = /^(?:www\.)?github\.com\//iu;
const GITHUB_HOSTS: ReadonlySet<string> = new Set(['github.com', 'www.github.com']);
const ALLOWED_PROTOCOLS: ReadonlySet<string> = new Set(['https:', 'http:']);

function parseUrl(text: string): URL | null {
  try {
    return new URL(text);
  } catch {
    return null;
  }
}

/** The first two path segments of a GitHub link. */
function linkSegments(text: string): readonly string[] | null {
  const url = parseUrl(SCHEME.test(text) ? text : `https://${text}`);
  if (
    url === null ||
    !ALLOWED_PROTOCOLS.has(url.protocol) ||
    !GITHUB_HOSTS.has(url.hostname) ||
    url.username !== '' ||
    url.password !== '' ||
    url.port !== ''
  ) {
    return null;
  }
  const segments = url.pathname.split('/').filter((segment) => segment !== '');
  return segments.length >= 2 ? segments.slice(0, 2) : null;
}

/** `[owner, name]` of the input, or null. */
function segmentsOf(input: string): readonly string[] | null {
  const text = input.trim();
  if (SCHEME.test(text) || GITHUB_PREFIX.test(text)) {
    return linkSegments(text);
  }
  const parts = text.split('/');
  return parts.length === 2 ? parts : null;
}

function toRepoName(owner: string, rawName: string): RepoName | null {
  const name = rawName.endsWith('.git') ? rawName.slice(0, -'.git'.length) : rawName;
  if (!LOGIN.test(owner) || !REPO.test(name) || name === '.' || name === '..') {
    return null;
  }
  return { owner, name, fullName: `${owner}/${name}` };
}

export const repoNameInputSchema: z.ZodType<RepoName, string> = z
  .string()
  .max(2048)
  .transform((value, ctx): RepoName => {
    const [owner, name] = segmentsOf(value) ?? [];
    const parsed = owner === undefined || name === undefined ? null : toRepoName(owner, name);
    if (parsed === null) {
      ctx.addIssue({ code: 'custom', message: 'not-repo-name' });
      return z.NEVER;
    }
    return parsed;
  });
