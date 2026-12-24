// Checks a token against GitHub before it is saved (PRD 3.9, T2.07): whose it is, whether it can
// read private repositories and whether it can write stars. Two requests: `GET /user`, then one
// private repository from `GET /user/repos` (no `type` parameter, GNF Q6). The answer to
// `GET /user` also says when the token expires, for the library's renewal reminder (D62).
import { GitHubHttpError, type GitHubApiError } from '@/features/github-api/errors';
import {
  createGitHubClient,
  type GitHubClient,
  type GitHubClientOptions,
} from '@/features/github-api/http-client';
import {
  parseEach,
  restListSchema,
  restRepoSchema,
  restUserSchema,
} from '@/features/github-api/schemas';
import { userReposPath } from '@/features/github-api/user-repos-api';
import { ok, type Result } from '@/shared/result';
import type { Clock } from '@/shared/time/clock';
import type { AuthProfile, GitHubToken } from './token-schema';

export interface VerifiedToken {
  readonly login: string;
  readonly canReadPrivate: boolean;
  readonly canWriteStars: boolean;
  /** When the token expires, as an ISO time; null for a token without an expiry. */
  readonly expiresAt: string | null;
}

export type VerifyTokenOptions = Omit<GitHubClientOptions, 'token'>;

/** Classic scopes that allow starring: `public_repo`, and `repo`, which includes it. */
const STAR_WRITE_SCOPES: ReadonlySet<string> = new Set(['repo', 'public_repo']);

function canWriteStarsFrom(scopes: readonly string[] | null): boolean {
  // Gate G4 interim default (spike not run yet): a fine-grained token sends no scopes, and no
  // read-only request shows "Starring: Read and write", so it counts as false until a star write
  // succeeds (P3, P7). A classic token lists its scopes in `x-oauth-scopes`.
  return scopes !== null && scopes.some((scope) => STAR_WRITE_SCOPES.has(scope));
}

async function probePrivateAccess(client: GitHubClient): Promise<Result<boolean, GitHubApiError>> {
  // Gate G4 interim default (spike not run yet): onboarding asks for the broad set (All
  // repositories, Metadata: Read, Contents: Read); access is confirmed by a private repository
  // coming back, never assumed. A token without private repositories reads as false.
  const page = await client.getJson(
    userReposPath({ visibility: 'private', perPage: 1 }),
    restListSchema,
  );
  if (!page.success) {
    return page.error instanceof GitHubHttpError ? ok(false) : page;
  }
  return ok(parseEach(restRepoSchema, page.data.data).valid.some((repo) => repo.private));
}

export async function verifyToken(
  token: GitHubToken,
  options: VerifyTokenOptions = {},
): Promise<Result<VerifiedToken, GitHubApiError>> {
  const client = createGitHubClient({ ...options, token });
  const user = await client.getJson('/user', restUserSchema);
  if (!user.success) {
    return user;
  }
  const canReadPrivate = await probePrivateAccess(client);
  if (!canReadPrivate.success) {
    return canReadPrivate;
  }
  return ok({
    login: user.data.data.login,
    canReadPrivate: canReadPrivate.data,
    canWriteStars: canWriteStarsFrom(user.data.oauthScopes),
    expiresAt: user.data.tokenExpiresAt,
  });
}

/** The `auth.profile` record for a verified token. */
export function toAuthProfile(verified: VerifiedToken, clock: Clock): AuthProfile {
  return {
    ...verified,
    verifiedAt: new Date(clock.now()).toISOString(),
    canGists: false,
    canLists: false,
  };
}
