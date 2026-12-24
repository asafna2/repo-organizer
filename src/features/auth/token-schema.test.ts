import { describe, expect, it } from 'vitest';
import {
  AUTH_PROFILE_KEY,
  AUTH_TOKEN_KEY,
  InvalidTokenError,
  OBFUSCATION_KEY_KEY,
  authProfileSchema,
  obfuscatedTokenSchema,
  parseToken,
} from './token-schema';

const FAKE_TOKEN = 'fake_token_for_tests_0001';

describe('storage keys', () => {
  it('match PRD 3.4', () => {
    expect([AUTH_TOKEN_KEY, AUTH_PROFILE_KEY, OBFUSCATION_KEY_KEY]).toEqual([
      'auth.token',
      'auth.profile',
      'crypto.obfuscationKey',
    ]);
  });
});

describe('parseToken', () => {
  it('accepts a token without a real GitHub prefix and trims pasted whitespace', () => {
    const parsed = parseToken(`  ${FAKE_TOKEN}\n`);

    expect(parsed).toEqual({ success: true, data: FAKE_TOKEN });
  });

  it.each([
    ['a short value', 'fake_token'],
    ['a value with an inner space', 'fake_token for_tests_0001'],
    ['a value with a hyphen', 'fake-token-for-tests-0001'],
    ['a very long value', 'x'.repeat(256)],
    ['an empty value', ''],
    ['a non-string value', 42],
  ])('rejects %s with InvalidTokenError', (_label, raw) => {
    const parsed = parseToken(raw);

    expect(parsed.success).toBe(false);
    expect(!parsed.success && parsed.error).toBeInstanceOf(InvalidTokenError);
  });

  it('never repeats the rejected value in the error', () => {
    const almost = 'fake_token_for_tests 0001';
    const parsed = parseToken(almost);

    expect(parsed.success).toBe(false);
    expect(JSON.stringify(parsed)).not.toContain('fake_token');
    expect(!parsed.success && parsed.error.message).not.toContain('fake_token');
    expect(!parsed.success && parsed.error.messageKey).toBe('errors.auth.tokenFormat');
  });
});

describe('obfuscatedTokenSchema', () => {
  it('accepts version 1 with base64 iv and data', () => {
    expect(
      obfuscatedTokenSchema.safeParse({ v: 1, iv: 'AAAAAAAAAAAAAAAA', data: 'AAAA' }).success,
    ).toBe(true);
  });

  it.each([
    ['a plain-text token', FAKE_TOKEN],
    ['another version', { v: 2, iv: 'AAAAAAAAAAAAAAAA', data: 'AAAA' }],
    ['data that is not base64', { v: 1, iv: 'AAAAAAAAAAAAAAAA', data: 'not base64!' }],
    ['a missing iv', { v: 1, data: 'AAAA' }],
  ])('rejects %s', (_label, raw) => {
    expect(obfuscatedTokenSchema.safeParse(raw).success).toBe(false);
  });
});

describe('authProfileSchema', () => {
  const profile = {
    login: 'example-user',
    verifiedAt: '2026-11-03T09:30:00Z',
    canReadPrivate: true,
    canWriteStars: false,
  };

  it('defaults the Gists and Lists capabilities to false until their phases', () => {
    expect(authProfileSchema.parse(profile)).toEqual({
      ...profile,
      canGists: false,
      canLists: false,
    });
  });

  it('rejects a profile without a login or with a bad date', () => {
    expect(authProfileSchema.safeParse({ ...profile, login: '' }).success).toBe(false);
    expect(authProfileSchema.safeParse({ ...profile, verifiedAt: 'today' }).success).toBe(false);
  });

  it('keeps the token expiry: a time, null for none, or absent in an older profile (D62)', () => {
    const at = '2026-12-31T12:00:00Z';

    expect(authProfileSchema.parse({ ...profile, expiresAt: at }).expiresAt).toBe(at);
    expect(authProfileSchema.parse({ ...profile, expiresAt: null }).expiresAt).toBeNull();
    expect('expiresAt' in authProfileSchema.parse(profile)).toBe(false);
    expect(authProfileSchema.safeParse({ ...profile, expiresAt: 'soon' }).success).toBe(false);
  });
});
