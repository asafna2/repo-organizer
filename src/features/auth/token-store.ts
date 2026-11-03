// The token and the verified profile in storage.local (PRD 3.4, 3.10). `auth.token` holds the
// token obfuscated, never as plain text; `crypto.obfuscationKey` holds the key; `auth.profile`
// what verification found. Every read goes through Zod, and an unreadable value counts as absent
// and leaves a value-free diagnostic. The token is never logged and never put into a message.
import { browser } from 'wxt/browser';
import { logger as sharedLogger, type Logger } from '@/shared/logger';
import { tryCatchAsync, type Result } from '@/shared/result';
import {
  TokenStorageError,
  createObfuscationKey,
  exportObfuscationKey,
  importObfuscationKey,
  obfuscateToken,
  revealToken,
} from './token-obfuscation';
import {
  AUTH_PROFILE_KEY,
  AUTH_TOKEN_KEY,
  OBFUSCATION_KEY_KEY,
  authProfileSchema,
  githubTokenSchema,
  obfuscatedTokenSchema,
  obfuscationKeySchema,
  type AuthProfile,
  type GitHubToken,
} from './token-schema';

/** The part of `browser.storage.local` the store uses; tests may pass a failing one. */
export interface LocalStorageArea {
  readonly get: (keys: string[]) => Promise<Record<string, unknown>>;
  readonly set: (items: Record<string, unknown>) => Promise<void>;
  readonly remove: (keys: string[]) => Promise<void>;
}

export interface TokenStore {
  readonly saveToken: (token: GitHubToken) => Promise<Result<void, TokenStorageError>>;
  /** The stored token; null when none is stored or it can no longer be read back. */
  readonly loadToken: () => Promise<Result<GitHubToken | null, TokenStorageError>>;
  /** Forgets the token and its profile. The key stays: it is not a secret. */
  readonly clearToken: () => Promise<Result<void, TokenStorageError>>;
  readonly saveProfile: (profile: AuthProfile) => Promise<Result<void, TokenStorageError>>;
  readonly loadProfile: () => Promise<Result<AuthProfile | null, TokenStorageError>>;
}

export interface TokenStoreOptions {
  readonly storage?: LocalStorageArea;
  readonly logger?: Logger;
}

interface Deps {
  readonly storage: LocalStorageArea;
  readonly log: Logger;
}

async function readKey({ storage, log }: Deps): Promise<CryptoKey | null> {
  const stored = (await storage.get([OBFUSCATION_KEY_KEY]))[OBFUSCATION_KEY_KEY];
  if (stored === undefined) {
    return null;
  }
  const encoded = obfuscationKeySchema.safeParse(stored);
  const key = encoded.success ? await importObfuscationKey(encoded.data) : null;
  if (key === null || !key.success) {
    log.warn('The stored obfuscation key is unreadable and was ignored.', {
      key: OBFUSCATION_KEY_KEY,
    });
    return null;
  }
  return key.data;
}

async function keyForWriting(deps: Deps): Promise<CryptoKey> {
  const existing = await readKey(deps);
  if (existing !== null) {
    return existing;
  }
  const created = await createObfuscationKey();
  await deps.storage.set({ [OBFUSCATION_KEY_KEY]: await exportObfuscationKey(created) });
  return created;
}

function ignoreToken(log: Logger, reason: 'schema' | 'key' | 'crypto'): null {
  log.warn('The stored token is unreadable and was ignored.', { key: AUTH_TOKEN_KEY, reason });
  return null;
}

async function loadToken(deps: Deps): Promise<GitHubToken | null> {
  const stored = (await deps.storage.get([AUTH_TOKEN_KEY]))[AUTH_TOKEN_KEY];
  if (stored === undefined) {
    return null;
  }
  const record = obfuscatedTokenSchema.safeParse(stored);
  if (!record.success) {
    return ignoreToken(deps.log, 'schema');
  }
  const key = await readKey(deps);
  if (key === null) {
    return ignoreToken(deps.log, 'key');
  }
  const revealed = await revealToken(record.data, key);
  const token = revealed.success ? githubTokenSchema.safeParse(revealed.data) : null;
  return token?.success === true ? token.data : ignoreToken(deps.log, 'crypto');
}

async function loadProfile({ storage, log }: Deps): Promise<AuthProfile | null> {
  const stored = (await storage.get([AUTH_PROFILE_KEY]))[AUTH_PROFILE_KEY];
  if (stored === undefined) {
    return null;
  }
  const profile = authProfileSchema.safeParse(stored);
  if (!profile.success) {
    log.warn('The stored profile is invalid and was ignored.', { key: AUTH_PROFILE_KEY });
    return null;
  }
  return profile.data;
}

export function createTokenStore(options: TokenStoreOptions = {}): TokenStore {
  const deps: Deps = {
    storage: options.storage ?? browser.storage.local,
    log: options.logger ?? sharedLogger,
  };
  const failure = () => new TokenStorageError('storage');
  return {
    saveToken: (token) =>
      tryCatchAsync(async () => {
        const key = await keyForWriting(deps);
        await deps.storage.set({ [AUTH_TOKEN_KEY]: await obfuscateToken(token, key) });
      }, failure),
    loadToken: () => tryCatchAsync(() => loadToken(deps), failure),
    clearToken: () =>
      tryCatchAsync(() => deps.storage.remove([AUTH_TOKEN_KEY, AUTH_PROFILE_KEY]), failure),
    saveProfile: (profile) =>
      tryCatchAsync(
        () => deps.storage.set({ [AUTH_PROFILE_KEY]: authProfileSchema.parse(profile) }),
        failure,
      ),
    loadProfile: () => tryCatchAsync(() => loadProfile(deps), failure),
  };
}
