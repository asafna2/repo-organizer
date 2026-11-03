// Hides the token at rest with AES-GCM, using a key that is itself stored locally (PRD 3.10).
// This is obfuscation, not secrecy: anyone with access to the browser profile or the extension's
// developer tools can recover the token. It only prevents casual exposure, for example in a
// screenshot or while debugging storage, and the interface says so.
import { err, ok, type Result } from '@/shared/result';
import type { ObfuscatedToken } from './token-schema';

const ALGORITHM = 'AES-GCM';
const IV_BYTES = 12;
const KEY_USAGES: readonly KeyUsage[] = ['encrypt', 'decrypt'];

export type TokenStorageFailure = 'storage' | 'crypto' | 'invalid';

export class TokenStorageError extends Error {
  override readonly name = 'TokenStorageError';
  readonly code = 'token-storage';
  readonly messageKey = 'errors.auth.storage';

  constructor(readonly reason: TokenStorageFailure) {
    super(`The token could not be stored or read (${reason}).`);
  }
}

function toBase64(bytes: Uint8Array): string {
  return btoa(Array.from(bytes, (byte) => String.fromCharCode(byte)).join(''));
}

function fromBase64(text: string): Uint8Array<ArrayBuffer> {
  return Uint8Array.from(atob(text), (char) => char.charCodeAt(0));
}

export function createObfuscationKey(): Promise<CryptoKey> {
  return crypto.subtle.generateKey({ name: ALGORITHM, length: 256 }, true, KEY_USAGES);
}

export async function exportObfuscationKey(key: CryptoKey): Promise<string> {
  return toBase64(new Uint8Array(await crypto.subtle.exportKey('raw', key)));
}

export async function importObfuscationKey(
  encoded: string,
): Promise<Result<CryptoKey, TokenStorageError>> {
  try {
    const raw = fromBase64(encoded);
    return ok(await crypto.subtle.importKey('raw', raw, ALGORITHM, true, KEY_USAGES));
  } catch {
    return err(new TokenStorageError('crypto'));
  }
}

export async function obfuscateToken(token: string, key: CryptoKey): Promise<ObfuscatedToken> {
  const iv = crypto.getRandomValues(new Uint8Array(IV_BYTES));
  const encoded = new TextEncoder().encode(token);
  const data = await crypto.subtle.encrypt({ name: ALGORITHM, iv }, key, encoded);
  return { v: 1, iv: toBase64(iv), data: toBase64(new Uint8Array(data)) };
}

export async function revealToken(
  stored: ObfuscatedToken,
  key: CryptoKey,
): Promise<Result<string, TokenStorageError>> {
  try {
    const iv = fromBase64(stored.iv);
    const plain = await crypto.subtle.decrypt(
      { name: ALGORITHM, iv },
      key,
      fromBase64(stored.data),
    );
    return ok(new TextDecoder().decode(plain));
  } catch {
    return err(new TokenStorageError('crypto'));
  }
}
