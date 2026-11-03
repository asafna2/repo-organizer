import type { Result } from '@/shared/result';
import type { ObfuscatedToken } from './token-schema';

export type TokenStorageFailure = 'storage' | 'crypto' | 'invalid';

export class TokenStorageError extends Error {
  readonly code = 'token-storage';
  readonly messageKey = 'errors.auth.storage';

  constructor(readonly reason: TokenStorageFailure) {
    super('not implemented');
  }
}

export function createObfuscationKey(): Promise<CryptoKey> {
  throw new Error('not implemented');
}

export function exportObfuscationKey(key: CryptoKey): Promise<string> {
  throw new Error(`not implemented: ${key.type}`);
}

export function importObfuscationKey(
  encoded: string,
): Promise<Result<CryptoKey, TokenStorageError>> {
  throw new Error(`not implemented: ${String(encoded.length)}`);
}

export function obfuscateToken(token: string, key: CryptoKey): Promise<ObfuscatedToken> {
  throw new Error(`not implemented: ${String(token.length)} ${key.type}`);
}

export function revealToken(
  stored: ObfuscatedToken,
  key: CryptoKey,
): Promise<Result<string, TokenStorageError>> {
  throw new Error(`not implemented: ${String(stored.v)} ${key.type}`);
}
