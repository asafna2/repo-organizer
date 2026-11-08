// Round 3, the user's item 17 (T11.06 brought forward): how one of the viewer's forks stands
// against its upstream. `GET /repos/{fork}` names the upstream (`parent`, Gate G6: list answers
// do not carry it) and both default branches; then
// `GET /repos/{parent}/compare/{parentBranch}...{forkOwner}:{forkBranch}?per_page=1` counts the
// commits the fork has that the upstream lacks (`ahead_by`) and the ones it lacks
// (`behind_by`). One commit per page keeps the commit list short, but the first page still
// carries up to 300 changed files with their patches, so the answer can be large: the client
// reads it as a stream and refuses it past its 5 MB cap (security review LOW-3, round 3), and
// that fork then fails alone. (Asking for page 2 would drop the file list, but that is not
// verified against GitHub's documentation here, so the payload stays as it was.) A fork without a
// parent, or a compare GitHub refuses with 404 or 422 (a missing branch, no common history), is an
// answer with no state, by design, with the requests left from the refusal or else from the fork
// answer (code review L4); any other failure is an error for the caller to judge. Names pass
// GitHub's rules before any request and are encoded into the path, one part at a time.
import { z } from 'zod';
import type { ForkState } from '@/shared/db/types';
import { err, ok, type Result } from '@/shared/result';
import { GitHubHttpError, GitHubValidationError, type GitHubApiError } from './errors';
import type { GitHubClient, RequestOptions } from './http-client';
import { splitRepoFullName } from './repo-name';

export interface ForkComparison {
  readonly parentFullName: string | null;
  readonly state: ForkState | null;
  readonly aheadBy: number;
  readonly behindBy: number;
  /** `x-ratelimit-remaining` of the last answer, or null. */
  readonly rateRemaining: number | null;
}

const BRANCH_FORBIDDEN = /[\s~^:?*\\[\]]/u;

/** A branch name as git allows it: no `..`, no space, no `~^:?*[\`, no control character. */
function isBranchName(name: string): boolean {
  return (
    !name.includes('..') &&
    !BRANCH_FORBIDDEN.test(name) &&
    Array.from({ length: name.length }, (_, index) => name.charCodeAt(index)).every(
      (code) => code >= 0x20,
    )
  );
}

const branchSchema = z.string().min(1).max(255).refine(isBranchName);

const fullNameSchema = z.string().refine((name) => splitRepoFullName(name) !== null);

const forkSchema = z.object({
  full_name: fullNameSchema,
  default_branch: branchSchema,
  owner: z.object({ login: z.string().min(1).max(39) }),
  parent: z.object({ full_name: fullNameSchema, default_branch: branchSchema }).optional(),
});

const count = z.number().int().nonnegative().max(10_000_000);

const compareSchema = z.object({
  status: z.enum(['identical', 'ahead', 'behind', 'diverged']),
  ahead_by: count,
  behind_by: count,
});

/** No compare could be made: what the fork row keeps then. */
const UNCOMPARED = { state: null, aheadBy: 0, behindBy: 0 } as const;

function encodeRef(ref: string): string {
  return ref.split('/').map(encodeURIComponent).join('/');
}

function repoPath(fullName: string): string {
  const parts = splitRepoFullName(fullName);
  return parts === null
    ? ''
    : `/repos/${encodeURIComponent(parts.owner)}/${encodeURIComponent(parts.name)}`;
}

/** The compare of the upstream's `base` branch with `owner`'s `head` branch, one commit a page. */
export function comparePath(parent: string, base: string, owner: string, head: string): string {
  const basehead = `${encodeRef(base)}...${encodeURIComponent(owner)}:${encodeRef(head)}`;
  return `${repoPath(parent)}/compare/${basehead}?per_page=1`;
}

function isUncomparable(error: GitHubApiError): error is GitHubHttpError {
  return error instanceof GitHubHttpError && (error.status === 404 || error.status === 422);
}

/** How the fork `fullName` stands against its upstream; see the file comment. */
export async function compareForkWithParent(
  client: GitHubClient,
  fullName: string,
  options: RequestOptions = {},
): Promise<Result<ForkComparison, GitHubApiError>> {
  if (splitRepoFullName(fullName) === null) {
    return err(new GitHubValidationError(['fullName']));
  }
  const fork = await client.getJson(repoPath(fullName), forkSchema, options);
  if (!fork.success) {
    return fork;
  }
  const { parent, owner, default_branch: head } = fork.data.data;
  if (parent === undefined) {
    return ok({
      parentFullName: null,
      ...UNCOMPARED,
      rateRemaining: fork.data.rateLimit.remaining,
    });
  }
  const path = comparePath(parent.full_name, parent.default_branch, owner.login, head);
  const compared = await client.getJson(path, compareSchema, options);
  if (!compared.success) {
    if (!isUncomparable(compared.error)) {
      return compared;
    }
    const rateRemaining = compared.error.rateRemaining ?? fork.data.rateLimit.remaining;
    return ok({ parentFullName: parent.full_name, ...UNCOMPARED, rateRemaining });
  }
  const { status, ahead_by: aheadBy, behind_by: behindBy } = compared.data.data;
  const rateRemaining = compared.data.rateLimit.remaining;
  return ok({ parentFullName: parent.full_name, state: status, aheadBy, behindBy, rateRemaining });
}
