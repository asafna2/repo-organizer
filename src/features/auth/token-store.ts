// The token and the verified profile (PRD 3.4, 3.10). `auth.token` in storage.local holds the
// token obfuscated, never as plain text, and `auth.profile` what verification found. The key is a
// non-extractable CryptoKey in the extension's IndexedDB (`meta` entry `obfuscationKey`), out of
// reach of content scripts, which can read storage.local (security review M2). Every read goes
// through Zod, and an unreadable value counts as absent and leaves a value-free diagnostic. The
// token is never logged and never put into a message. `readToken` tells an absent token apart
// from one that is stored but unreadable, as after the IndexedDB with the key was wiped (D62).
import { browser } from 'wxt/browser';
import { getDb, type RepoOrganizerDb } from '@/shared/db/db';
import { metaEntrySchema } from '@/shared/db/schema';
import { logger as sharedLogger, type Logger } from '@/shared/logger';
import { tryCatchAsync, type Result } from '@/shared/result';
import {
  TokenStorageError,
  createObfuscationKey,
  obfuscateToken,
  revealToken,
} from './token-obfuscation';
import {
  AUTH_PROFILE_KEY,
  AUTH_TOKEN_KEY,
  OBFUSCATION_KEY_ENTRY,
  OBFUSCATION_KEY_KEY,
  authProfileSchema,
  githubTokenSchema,
  obfuscatedTokenSchema,
  type AuthProfile,
  type GitHubToken,
} from './token-schema';

/** The part of `browser.storage.local` the store uses; tests may pass a failing one. */
export interface LocalStorageArea {
  readonly get: (keys: string[]) => Promise<Record<string, unknown>>;
  readonly set: (items: Record<string, unknown>) => Promise<void>;
  readonly remove: (keys: string[]) => Promise<void>;
}

/** What `auth.token` holds: nothing, a token, or a record that can no longer be read back. */
export type StoredToken =
  | { readonly kind: 'none' }
  | { readonly kind: 'readable'; readonly token: GitHubToken }
  | { readonly kind: 'unreadable' };

export interface TokenStore {
  readonly saveToken: (token: GitHubToken) => Promise<Result<void, TokenStorageError>>;
  /** The stored token; null when none is stored or it can no longer be read back. */
  readonly loadToken: () => Promise<Result<GitHubToken | null, TokenStorageError>>;
  /** As `loadToken`, but an unreadable token is told apart from none (D62). */
  readonly readToken: () => Promise<Result<StoredToken, TokenStorageError>>;
  /** Forgets the token and its profile. The key stays: it is not a secret. */
  readonly clearToken: () => Promise<Result<void, TokenStorageError>>;
  readonly saveProfile: (profile: AuthProfile) => Promise<Result<void, TokenStorageError>>;
  readonly loadProfile: () => Promise<Result<AuthProfile | null, TokenStorageError>>;
}

export interface TokenStoreOptions {
  readonly storage?: LocalStorageArea;
  /** The extension IndexedDB that holds the key; `getDb()` by default. */
  readonly db?: RepoOrganizerDb;
  readonly logger?: Logger;
}

interface Deps {
  readonly storage: LocalStorageArea;
  readonly db: RepoOrganizerDb;
  readonly log: Logger;
}

async function readKey({ db, log }: Deps): Promise<CryptoKey | null> {
  const stored = await db.meta.get(OBFUSCATION_KEY_ENTRY);
  if (stored === undefined) {
    return null;
  }
  const entry = metaEntrySchema.safeParse(stored);
  if (!entry.success || entry.data.key !== 'obfuscationKey') {
    log.warn('The stored obfuscation key is unreadable and was ignored.', {
      key: OBFUSCATION_KEY_ENTRY,
    });
    return null;
  }
  return entry.data.value;
}

/** The stored key, or a new one; two saves at once still end up with a single key. */
async function keyForWriting(deps: Deps): Promise<CryptoKey> {
  const existing = await readKey(deps);
  if (existing !== null) {
    return existing;
  }
  // WebCrypto is not IndexedDB: the key is made before the transaction, which a non-Dexie await
  // would end.
  const created = await createObfuscationKey();
  return deps.db.transaction('rw', deps.db.meta, async () => {
    const raced = await readKey(deps);
    if (raced !== null) {
      return raced;
    }
    await deps.db.meta.put({ key: 'obfuscationKey', value: created });
    return created;
  });
}

/** A key and a token that a build before the review fix left in storage.local are removed. */
async function dropLegacy({ storage, log }: Deps): Promise<void> {
  const stored = await storage.get([OBFUSCATION_KEY_KEY]);
  if (stored[OBFUSCATION_KEY_KEY] === undefined) {
    return;
  }
  await storage.remove([OBFUSCATION_KEY_KEY, AUTH_TOKEN_KEY]);
  log.warn('Removed a token saved by an older build; the token must be connected again.', {
    key: OBFUSCATION_KEY_KEY,
  });
}

const UNREADABLE: StoredToken = { kind: 'unreadable' };

function ignoreToken(log: Logger, reason: 'schema' | 'key' | 'crypto'): StoredToken {
  log.warn('The stored token is unreadable and was ignored.', { key: AUTH_TOKEN_KEY, reason });
  return UNREADABLE;
}

async function readToken(deps: Deps): Promise<StoredToken> {
  await dropLegacy(deps);
  const stored = (await deps.storage.get([AUTH_TOKEN_KEY]))[AUTH_TOKEN_KEY];
  if (stored === undefined) {
    return { kind: 'none' };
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
  return token?.success === true
    ? { kind: 'readable', token: token.data }
    : ignoreToken(deps.log, 'crypto');
}

async function loadToken(deps: Deps): Promise<GitHubToken | null> {
  const stored = await readToken(deps);
  return stored.kind === 'readable' ? stored.token : null;
}

async function saveToken(deps: Deps, token: GitHubToken): Promise<void> {
  await dropLegacy(deps);
  const key = await keyForWriting(deps);
  await deps.storage.set({ [AUTH_TOKEN_KEY]: await obfuscateToken(token, key) });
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
    db: options.db ?? getDb(),
    log: options.logger ?? sharedLogger,
  };
  const failure = () => new TokenStorageError('storage');
  return {
    saveToken: (token) => tryCatchAsync(() => saveToken(deps, token), failure),
    loadToken: () => tryCatchAsync(() => loadToken(deps), failure),
    readToken: () => tryCatchAsync(() => readToken(deps), failure),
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
