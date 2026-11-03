import { describe, expect, it } from 'vitest';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import { createLogger } from '@/shared/logger';
import { TokenStorageError } from './token-obfuscation';
import {
  AUTH_PROFILE_KEY,
  AUTH_TOKEN_KEY,
  OBFUSCATION_KEY_KEY,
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

function setup() {
  const log = createLogger({ dev: false });
  return { log, store: createTokenStore({ logger: log }) };
}

async function storedText(): Promise<string> {
  return JSON.stringify(await fakeBrowser.storage.local.get(null));
}

describe('createTokenStore: the token', () => {
  it('saves the token and loads it back', async () => {
    const { store } = setup();

    expect(await store.saveToken(token())).toEqual({ success: true, data: undefined });
    expect(await store.loadToken()).toEqual({ success: true, data: FAKE_TOKEN });
  });

  it('never stores the token as plain text', async () => {
    const { store } = setup();
    await store.saveToken(token());

    const stored = await fakeBrowser.storage.local.get([AUTH_TOKEN_KEY, OBFUSCATION_KEY_KEY]);

    expect(await storedText()).not.toContain(FAKE_TOKEN);
    expect(stored[AUTH_TOKEN_KEY]).toMatchObject({ v: 1 });
    expect(typeof stored[OBFUSCATION_KEY_KEY]).toBe('string');
  });

  it('loads null when no token is stored', async () => {
    expect(await setup().store.loadToken()).toEqual({ success: true, data: null });
  });

  it('keeps one key across saves, so a replaced token stays readable', async () => {
    const { store } = setup();
    await store.saveToken(token());
    const firstKey = (await fakeBrowser.storage.local.get(OBFUSCATION_KEY_KEY))[
      OBFUSCATION_KEY_KEY
    ];

    await store.saveToken(token('fake_token_for_tests_0002'));

    expect((await fakeBrowser.storage.local.get(OBFUSCATION_KEY_KEY))[OBFUSCATION_KEY_KEY]).toBe(
      firstKey,
    );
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
    await fakeBrowser.storage.local.set({ [OBFUSCATION_KEY_KEY]: btoa('x'.repeat(32)) });

    expect(await store.loadToken()).toEqual({ success: true, data: null });

    await fakeBrowser.storage.local.remove(OBFUSCATION_KEY_KEY);
    expect(await store.loadToken()).toEqual({ success: true, data: null });
    expect(log.entries().map((entry) => entry.context?.['reason'])).toEqual(['crypto', 'key']);
  });

  it('treats an unreadable key as no key and replaces it on the next save', async () => {
    const { log, store } = setup();
    await fakeBrowser.storage.local.set({ [OBFUSCATION_KEY_KEY]: btoa('ten bytes!') });

    await store.saveToken(token());

    expect(await store.loadToken()).toEqual({ success: true, data: FAKE_TOKEN });
    expect(log.entries()[0]).toMatchObject({ context: { key: OBFUSCATION_KEY_KEY } });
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
    await fakeBrowser.storage.local.set({ [OBFUSCATION_KEY_KEY]: btoa('x'.repeat(32)) });
    await store.loadToken();

    expect(JSON.stringify(log.entries())).not.toContain(FAKE_TOKEN);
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
    const store = createTokenStore({ storage: broken, logger: createLogger({ dev: false }) });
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
