// The token at its boundaries (PRD 3.4, 3.10): what the user pastes, what storage.local holds
// under `auth.token`, and the verified profile under `auth.profile`. A rejected value is never
// repeated back: callers get `InvalidTokenError`, which carries no input.
import { z } from 'zod';
import { err, ok, type Result } from '@/shared/result';

export const AUTH_TOKEN_KEY = 'auth.token';
export const AUTH_PROFILE_KEY = 'auth.profile';
/**
 * Where builds before the review fix kept the key, in storage.local next to the ciphertext. The
 * token store only reads it to remove it (security review M2).
 */
export const OBFUSCATION_KEY_KEY = 'crypto.obfuscationKey';
/** The `meta` entry of the extension IndexedDB that holds the non-extractable key. */
export const OBFUSCATION_KEY_ENTRY = 'obfuscationKey';

/**
 * A personal access token as pasted: trimmed, then 20 to 255 letters, digits or underscores.
 * Fine-grained, classic and test tokens all fit; no prefix is required or checked.
 */
export const githubTokenSchema = z
  .string()
  .trim()
  .min(20)
  .max(255)
  .regex(/^\w+$/)
  .brand<'GitHubToken'>();
export type GitHubToken = z.output<typeof githubTokenSchema>;

export class InvalidTokenError extends Error {
  override readonly name = 'InvalidTokenError';
  readonly code = 'invalid-token';
  readonly messageKey = 'errors.auth.tokenFormat';

  constructor() {
    super('The value is not a GitHub token.');
  }
}

export function parseToken(raw: unknown): Result<GitHubToken, InvalidTokenError> {
  const parsed = githubTokenSchema.safeParse(raw);
  return parsed.success ? ok(parsed.data) : err(new InvalidTokenError());
}

/** `auth.token`: AES-GCM ciphertext and IV in base64. Hidden, not secret (PRD 3.10). */
export const obfuscatedTokenSchema = z
  .object({ v: z.literal(1), iv: z.base64().max(64), data: z.base64().max(1024) })
  .readonly();
export type ObfuscatedToken = z.output<typeof obfuscatedTokenSchema>;

/** `auth.profile`: what verification found. Gists (P8) and Lists (P4, P9) are checked later. */
export const authProfileSchema = z
  .object({
    login: z.string().min(1).max(100),
    verifiedAt: z.iso.datetime(),
    canReadPrivate: z.boolean(),
    canWriteStars: z.boolean(),
    canGists: z.boolean().default(false),
    canLists: z.boolean().default(false),
  })
  .readonly();
export type AuthProfile = z.output<typeof authProfileSchema>;
