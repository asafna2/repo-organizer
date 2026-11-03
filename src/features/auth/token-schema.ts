import { z } from 'zod';
import type { Result } from '@/shared/result';

export const AUTH_TOKEN_KEY = 'auth.token';
export const AUTH_PROFILE_KEY = 'auth.profile';
export const OBFUSCATION_KEY_KEY = 'crypto.obfuscationKey';

export type GitHubToken = string & z.$brand<'GitHubToken'>;

export class InvalidTokenError extends Error {
  readonly code = 'invalid-token';
  readonly messageKey = 'errors.auth.tokenFormat';
}

export function parseToken(raw: unknown): Result<GitHubToken, InvalidTokenError> {
  throw new Error(`not implemented: ${typeof raw}`);
}

export interface ObfuscatedToken {
  readonly v: 1;
  readonly iv: string;
  readonly data: string;
}

export const obfuscatedTokenSchema: z.ZodType<ObfuscatedToken> = z.never();
export const obfuscationKeySchema: z.ZodType<string> = z.never();

export interface AuthProfile {
  readonly login: string;
  readonly verifiedAt: string;
  readonly canReadPrivate: boolean;
  readonly canWriteStars: boolean;
  readonly canGists: boolean;
  readonly canLists: boolean;
}

export const authProfileSchema: z.ZodType<AuthProfile> = z.never();
