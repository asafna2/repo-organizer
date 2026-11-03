import type { Logger } from '@/shared/logger';
import type { Result } from '@/shared/result';
import type { TokenStorageError } from './token-obfuscation';
import type { AuthProfile, GitHubToken } from './token-schema';

export interface LocalStorageArea {
  readonly get: (keys: string[]) => Promise<Record<string, unknown>>;
  readonly set: (items: Record<string, unknown>) => Promise<void>;
  readonly remove: (keys: string[]) => Promise<void>;
}

export interface TokenStore {
  readonly saveToken: (token: GitHubToken) => Promise<Result<void, TokenStorageError>>;
  readonly loadToken: () => Promise<Result<GitHubToken | null, TokenStorageError>>;
  readonly clearToken: () => Promise<Result<void, TokenStorageError>>;
  readonly saveProfile: (profile: AuthProfile) => Promise<Result<void, TokenStorageError>>;
  readonly loadProfile: () => Promise<Result<AuthProfile | null, TokenStorageError>>;
}

export interface TokenStoreOptions {
  readonly storage?: LocalStorageArea;
  readonly logger?: Logger;
}

export function createTokenStore(options: TokenStoreOptions = {}): TokenStore {
  throw new Error(`not implemented: ${typeof options}`);
}
