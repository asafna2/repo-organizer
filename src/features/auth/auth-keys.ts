// The keys under which the token, the profile and the obfuscation key live (PRD 3.4, 3.10). This
// module imports nothing, so scripts/build-checks.ts can read the same constants under plain
// Node and look for them in the content script bundle (security review L2); token-schema.ts
// re-exports them for the app.
export const AUTH_TOKEN_KEY = 'auth.token';
export const AUTH_PROFILE_KEY = 'auth.profile';
/**
 * Where builds before the review fix kept the key, in storage.local next to the ciphertext. The
 * token store only reads it to remove it (security review M2).
 */
export const OBFUSCATION_KEY_KEY = 'crypto.obfuscationKey';
/** The `meta` entry of the extension IndexedDB that holds the non-extractable key. */
export const OBFUSCATION_KEY_ENTRY = 'obfuscationKey';
/** The key the separate Lists token of P9 (github-lists/lists-token.ts) will use. */
export const LISTS_TOKEN_KEY = 'auth.listsToken';

/** Every key above: none of them may appear in a content script bundle. */
export const AUTH_SECRET_KEYS = [
  AUTH_TOKEN_KEY,
  AUTH_PROFILE_KEY,
  OBFUSCATION_KEY_KEY,
  OBFUSCATION_KEY_ENTRY,
  LISTS_TOKEN_KEY,
] as const;
