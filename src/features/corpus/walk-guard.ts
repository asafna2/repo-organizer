// Bounds on a corpus walk (review L4, security L1): a Link `next` that points back to a page the
// call has already read, a `next` too long to keep as a checkpoint, or a walk past the page cap
// fails with a validation error instead of looping until the rate limit runs out.
import { GitHubValidationError } from '@/features/github-api/errors';

/** The most pages one call walks per source: 2,000 pages of 100 are 200,000 repositories. */
export const MAX_PAGES_PER_CALL = 2000;
/** The longest `next` URL a walk follows and keeps as its checkpoint. */
export const MAX_NEXT_URL_LENGTH = 2048;

/** What one call has walked so far. */
export interface WalkTrail {
  /** The pages this call fetched, as absolute URLs. */
  readonly visited: ReadonlySet<string>;
  /** The pages this call fetched. */
  readonly pages: number;
}

export const EMPTY_TRAIL: WalkTrail = { visited: new Set(), pages: 0 };

/** A path on the API base, or an absolute URL, as the absolute URL the client requests. */
function absoluteOn(baseUrl: string, url: string): string {
  return url.startsWith('/') ? `${baseUrl}${url}` : url;
}

/** The trail after fetching `url`. */
export function walked(trail: WalkTrail, url: string, baseUrl: string): WalkTrail {
  return { visited: new Set([...trail.visited, absoluteOn(baseUrl, url)]), pages: trail.pages + 1 };
}

/** Why the walk must not follow `next`, or null when it may (or when there is no next page). */
export function nextProblem(
  next: string | null,
  trail: WalkTrail,
  baseUrl: string,
  maxPages: number,
): GitHubValidationError | null {
  if (next === null) {
    return null;
  }
  const repeats = trail.visited.has(absoluteOn(baseUrl, next));
  const tooLong = next.length > MAX_NEXT_URL_LENGTH;
  return repeats || tooLong || trail.pages >= maxPages
    ? new GitHubValidationError(['nextUrl'])
    : null;
}
