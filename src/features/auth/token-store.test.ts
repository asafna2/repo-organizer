import { describe, expect, it } from 'vitest';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import { setupTestDb } from '../../../tests/support/corpus-sync';
import { createLogger } from '@/shared/logger';
import { TokenStorageError } from './token-obfuscation';
import {
  AUTH_PROFILE_KEY,
  AUTH_TOKEN_KEY,
  OBFUSCATION_KEY_KEY,
  obfuscatedTokenSchema,
  parseToken,
  type AuthProfile,
  type GitHubToken,
} from './token-schema';
import { createTokenStore, type LocalStorageArea } from './token-store';

const FAKE_TOKEN = 'fake_token_for_tests_0001';

function token(raw: string = FAKE_TOKEN): GitHubToken {
  const parsed = parseToken(raw);
  if (!parsed.success) {
    throw new Error('Test token must be valid.');
  }
  return parsed.data;
}

const profile: AuthProfile = {
  login: 'example-user',
  verifiedAt: '2026-11-03T09:30:00Z',
  canReadPrivate: true,
  canWriteStars: false,
  canGists: false,
  canLists: false,
};

const testDb = setupTestDb();

function setup() {
  const log = createLogger({ dev: false });
  return { log, store: createTokenStore({ logger: log, db: testDb() }) };
}

async function storedText(): Promise<string> {
  return JSON.stringify(await fakeBrowser.storage.local.get(null));
}

/** The key as the extension's IndexedDB holds it (`meta` entry `obfuscationKey`). */
async function storedKey(): Promise<CryptoKey | null> {
  const entry: unknown = await testDb().meta.get('obfuscationKey');
  const value: unknown =
    typeof entry === 'object' && entry !== null && 'value' in entry ? entry.value : null;
  return value instanceof CryptoKey ? value : null;
}

/** Decrypts the stored `auth.token` with `key`, optionally with AES-GCM additional data. */
async function decryptStored(key: CryptoKey, additionalData?: string): Promise<string> {
  const record = obfuscatedTokenSchema.parse(
    (await fakeBrowser.storage.local.get(AUTH_TOKEN_KEY))[AUTH_TOKEN_KEY],
  );
  const bytes = (text: string) => Uint8Array.from(atob(text), (char) => char.charCodeAt(0));
  const params =
    additionalData === undefined
      ? { name: 'AES-GCM', iv: bytes(record.iv) }
      : {
          name: 'AES-GCM',
          iv: bytes(record.iv),
          additionalData: new TextEncoder().encode(additionalData),
        };
  const plain = await crypto.subtle.decrypt(params, key, bytes(record.data));
  return new TextDecoder().decode(plain);
}

describe('createTokenStore: the token', () => {
  it('saves the token and loads it back', async () => {
    const { store } = setup();

    expect(await store.saveToken(token())).toEqual({ success: true, data: undefined });
    expect(await store.loadToken()).toEqual({ success: true, data: FAKE_TOKEN });
  });

  it('keeps only ciphertext in storage.local, which content scripts can read (review M2)', async () => {
    const { store } = setup();
    await store.saveToken(token());

    const stored = await fakeBrowser.storage.local.get(null);

    expect(await storedText()).not.toContain(FAKE_TOKEN);
    expect(Object.keys(stored)).toEqual([AUTH_TOKEN_KEY]);
    expect(stored[AUTH_TOKEN_KEY]).toMatchObject({ v: 1 });
  });

  it('keeps the key in the extension IndexedDB, where it cannot be exported', async () => {
    const { store } = setup();
    await store.saveToken(token());

    const key = await storedKey();

    expect(key?.extractable).toBe(false);
    await expect(crypto.subtle.exportKey('raw', key as CryptoKey)).rejects.toThrow();
    expect(await decryptStored(key as CryptoKey, `${AUTH_TOKEN_KEY}:v1`)).toBe(FAKE_TOKEN);
  });

  it('binds the ciphertext to its slot with AES-GCM additional data (review L7)', async () => {
    const { store } = setup();
    await store.saveToken(token());
    const key = await storedKey();

    expect(key).not.toBeNull();
    await expect(decryptStored(key as CryptoKey)).rejects.toThrow();
  });

  it('removes a key and a token that an older build left in storage.local', async () => {
    const { log, store } = setup();
    await fakeBrowser.storage.local.set({
      [OBFUSCATION_KEY_KEY]: btoa('k'.repeat(32)),
      [AUTH_TOKEN_KEY]: { v: 1, iv: btoa('i'.repeat(12)), data: btoa('d'.repeat(40)) },
    });

    expect(await store.loadToken()).toEqual({ success: true, data: null });
    expect(await fakeBrowser.storage.local.get(null)).toEqual({});
    expect(log.entries()[0]).toMatchObject({
      level: 'warn',
      context: { key: OBFUSCATION_KEY_KEY },
    });
  });

  it('loads null when no token is stored', async () => {
    expect(await setup().store.loadToken()).toEqual({ success: true, data: null });
  });

  it('keeps one key across saves, so a replaced token stays readable', async () => {
    const { store } = setup();
    await store.saveToken(token());
    const firstKey = (await storedKey()) as CryptoKey;

    await store.saveToken(token('fake_token_for_tests_0002'));

    expect(await decryptStored(firstKey, `${AUTH_TOKEN_KEY}:v1`)).toBe('fake_token_for_tests_0002');
    expect(await store.loadToken()).toEqual({ success: true, data: 'fake_token_for_tests_0002' });
  });

  it.each([
    ['a plain-text value', FAKE_TOKEN],
    ['a record of another shape', { v: 9 }],
  ])('treats %s under auth.token as no token and leaves a diagnostic', async (_label, value) => {
    const { log, store } = setup();
    await fakeBrowser.storage.local.set({ [AUTH_TOKEN_KEY]: value });

    expect(await store.loadToken()).toEqual({ success: true, data: null });
    expect(log.entries()).toHaveLength(1);
    expect(log.entries()[0]).toMatchObject({ level: 'warn', context: { key: AUTH_TOKEN_KEY } });
  });

  it('treats a token whose key was replaced or lost as no token', async () => {
    const { log, store } = setup();
    await store.saveToken(token());
    const other = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, [
      'encrypt',
      'decrypt',
    ]);
    await testDb().meta.put({ key: 'obfuscationKey', value: other } as never);

    expect(await store.loadToken()).toEqual({ success: true, data: null });

    await testDb().meta.delete('obfuscationKey');
    expect(await store.loadToken()).toEqual({ success: true, data: null });
    expect(log.entries().map((entry) => entry.context?.['reason'])).toEqual(['crypto', 'key']);
  });

  it('treats an unreadable key as no key and replaces it on the next save', async () => {
    const { log, store } = setup();
    await testDb().meta.put({ key: 'obfuscationKey', value: 'not a key' } as never);

    await store.saveToken(token());

    expect(await store.loadToken()).toEqual({ success: true, data: FAKE_TOKEN });
    expect(log.entries()[0]).toMatchObject({ context: { key: 'obfuscationKey' } });
  });

  it('clears the token and the profile', async () => {
    const { store } = setup();
    await store.saveToken(token());
    await store.saveProfile(profile);

    expect((await store.clearToken()).success).toBe(true);
    expect(await store.loadToken()).toEqual({ success: true, data: null });
    expect(await store.loadProfile()).toEqual({ success: true, data: null });
  });

  it('never logs the token', async () => {
    const { log, store } = setup();
    await store.saveToken(token());
    await store.loadToken();
    await testDb().meta.put({ key: 'obfuscationKey', value: 'not a key' } as never);
    await store.loadToken();

    expect(JSON.stringify(log.entries())).not.toContain(FAKE_TOKEN);
  });
});

describe('createTokenStore: none, readable or unreadable (D62)', () => {
  it('tells no token apart from a readable one', async () => {
    const { store } = setup();

    expect(await store.readToken()).toEqual({ success: true, data: { kind: 'none' } });
    await store.saveToken(token());
    expect(await store.readToken()).toEqual({
      success: true,
      data: { kind: 'readable', token: FAKE_TOKEN },
    });
  });

  it('reads a token whose key went with the IndexedDB as stored but unreadable', async () => {
    const { log, store } = setup();
    await store.saveToken(token());
    await testDb().meta.delete('obfuscationKey');

    expect(await store.readToken()).toEqual({ success: true, data: { kind: 'unreadable' } });
    expect(await store.loadToken()).toEqual({ success: true, data: null });
    expect(log.entries().map((entry) => entry.context?.['reason'])).toEqual(['key', 'key']);
  });

  it.each([
    ['a record of another shape', { v: 9 }],
    ['a plain-text value', FAKE_TOKEN],
  ])('reads %s as stored but unreadable', async (_label, value) => {
    const { store } = setup();
    await fakeBrowser.storage.local.set({ [AUTH_TOKEN_KEY]: value });

    expect(await store.readToken()).toEqual({ success: true, data: { kind: 'unreadable' } });
  });

  it('reads a token sealed with another key as unreadable, until a new token is saved', async () => {
    const { store } = setup();
    await store.saveToken(token());
    const other = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, [
      'encrypt',
      'decrypt',
    ]);
    await testDb().meta.put({ key: 'obfuscationKey', value: other } as never);

    expect(await store.readToken()).toEqual({ success: true, data: { kind: 'unreadable' } });
    await store.saveToken(token('fake_token_for_tests_0002'));
    expect(await store.readToken()).toMatchObject({ data: { kind: 'readable' } });
  });

  it('returns TokenStorageError when storage refuses', async () => {
    const store = createTokenStore({
      storage: {
        get: () => Promise.reject(new Error('quota')),
        set: () => Promise.resolve(),
        remove: () => Promise.resolve(),
      },
      db: testDb(),
      logger: createLogger({ dev: false }),
    });

    const read = await store.readToken();

    expect(!read.success && read.error).toBeInstanceOf(TokenStorageError);
  });
});

describe('createTokenStore: the profile', () => {
  it('saves and loads the verified profile', async () => {
    const { store } = setup();

    await store.saveProfile(profile);

    expect(await store.loadProfile()).toEqual({ success: true, data: profile });
  });

  it('treats an invalid stored profile as none and leaves a diagnostic', async () => {
    const { log, store } = setup();
    await fakeBrowser.storage.local.set({ [AUTH_PROFILE_KEY]: { login: 7 } });

    expect(await store.loadProfile()).toEqual({ success: true, data: null });
    expect(log.entries()[0]).toMatchObject({ level: 'warn', context: { key: AUTH_PROFILE_KEY } });
  });

  it('refuses to save an invalid profile', async () => {
    const { store } = setup();

    const saved = await store.saveProfile({ ...profile, verifiedAt: 'today' });

    expect(saved.success).toBe(false);
    expect(await fakeBrowser.storage.local.get(AUTH_PROFILE_KEY)).toEqual({});
  });
});

describe('createTokenStore: storage failures', () => {
  const broken: LocalStorageArea = {
    get: () => Promise.reject(new Error('quota')),
    set: () => Promise.reject(new Error('quota')),
    remove: () => Promise.reject(new Error('quota')),
  };

  it('returns TokenStorageError instead of throwing', async () => {
    const store = createTokenStore({
      storage: broken,
      db: testDb(),
      logger: createLogger({ dev: false }),
    });
    const results = [
      await store.saveToken(token()),
      await store.loadToken(),
      await store.clearToken(),
      await store.saveProfile(profile),
      await store.loadProfile(),
    ];

    for (const result of results) {
      expect(result.success).toBe(false);
      expect(!result.success && result.error).toBeInstanceOf(TokenStorageError);
      expect(!result.success && result.error.messageKey).toBe('errors.auth.storage');
    }
  });
});
