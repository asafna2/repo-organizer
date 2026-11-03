// Hides the token at rest with AES-GCM, using a key that is itself stored locally (PRD 3.10).
// This is obfuscation, not secrecy: anyone with access to the browser profile or the extension's
// developer tools can recover the token. It only prevents casual exposure, for example in a
// screenshot or while debugging storage, and the interface says so. The key is non-extractable
// and lives in the extension's IndexedDB, never next to the ciphertext in storage.local, which
// content scripts can read (security review M2).
import { err, ok, type Result } from '@/shared/result';
import { AUTH_TOKEN_KEY, type ObfuscatedToken } from './token-schema';

const ALGORITHM = 'AES-GCM';
const IV_BYTES = 12;
const KEY_USAGES: readonly KeyUsage[] = ['encrypt', 'decrypt'];
/** Binds a ciphertext to its storage slot and format, so two slots cannot swap (review L7). */
const ADDITIONAL_DATA = new TextEncoder().encode(`${AUTH_TOKEN_KEY}:v1`);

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

/** A new 256-bit key that WebCrypto never lets out: it can only encrypt and decrypt. */
export function createObfuscationKey(): Promise<CryptoKey> {
  return crypto.subtle.generateKey({ name: ALGORITHM, length: 256 }, false, KEY_USAGES);
}

export async function obfuscateToken(token: string, key: CryptoKey): Promise<ObfuscatedToken> {
  const iv = crypto.getRandomValues(new Uint8Array(IV_BYTES));
  const encoded = new TextEncoder().encode(token);
  const params = { name: ALGORITHM, iv, additionalData: ADDITIONAL_DATA };
  const data = await crypto.subtle.encrypt(params, key, encoded);
  return { v: 1, iv: toBase64(iv), data: toBase64(new Uint8Array(data)) };
}

export async function revealToken(
  stored: ObfuscatedToken,
  key: CryptoKey,
): Promise<Result<string, TokenStorageError>> {
  try {
    const params = { name: ALGORITHM, iv: fromBase64(stored.iv), additionalData: ADDITIONAL_DATA };
    const plain = await crypto.subtle.decrypt(params, key, fromBase64(stored.data));
    return ok(new TextDecoder().decode(plain));
  } catch {
    return err(new TokenStorageError('crypto'));
  }
}
