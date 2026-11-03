import type { GitHubApiError } from '@/features/github-api/errors';
import type { GitHubClientOptions } from '@/features/github-api/http-client';
import type { Result } from '@/shared/result';
import type { Clock } from '@/shared/time/clock';
import type { AuthProfile, GitHubToken } from './token-schema';

export interface VerifiedToken {
  readonly login: string;
  readonly canReadPrivate: boolean;
  readonly canWriteStars: boolean;
}

export type VerifyTokenOptions = Omit<GitHubClientOptions, 'token'>;

export function verifyToken(
  token: GitHubToken,
  options: VerifyTokenOptions = {},
): Promise<Result<VerifiedToken, GitHubApiError>> {
  throw new Error(`not implemented: ${String(token.length)} ${typeof options}`);
}

export function toAuthProfile(verified: VerifiedToken, clock: Clock): AuthProfile {
  throw new Error(`not implemented: ${verified.login} ${String(clock.now())}`);
}
