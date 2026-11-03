import { describe, expect, it } from 'vitest';
import {
  TokenStorageError,
  createObfuscationKey,
  exportObfuscationKey,
  importObfuscationKey,
  obfuscateToken,
  revealToken,
} from './token-obfuscation';
import { obfuscatedTokenSchema } from './token-schema';

const FAKE_TOKEN = 'fake_token_for_tests_0001';

describe('token obfuscation (hidden, not secret: PRD 3.10)', () => {
  it('reveals what it hid', async () => {
    const key = await createObfuscationKey();
    const hidden = await obfuscateToken(FAKE_TOKEN, key);

    expect(await revealToken(hidden, key)).toEqual({ success: true, data: FAKE_TOKEN });
  });

  it('stores neither the token nor its base64 form', async () => {
    const hidden = await obfuscateToken(FAKE_TOKEN, await createObfuscationKey());
    const stored = JSON.stringify(hidden);

    expect(obfuscatedTokenSchema.safeParse(hidden).success).toBe(true);
    expect(stored).not.toContain(FAKE_TOKEN);
    expect(stored).not.toContain(btoa(FAKE_TOKEN));
  });

  it('uses a fresh IV every time', async () => {
    const key = await createObfuscationKey();
    const first = await obfuscateToken(FAKE_TOKEN, key);
    const second = await obfuscateToken(FAKE_TOKEN, key);

    expect(first.iv).not.toBe(second.iv);
    expect(first.data).not.toBe(second.data);
  });

  it('fails with TokenStorageError under another key or after tampering', async () => {
    const key = await createObfuscationKey();
    const hidden = await obfuscateToken(FAKE_TOKEN, key);
    const otherKey = await createObfuscationKey();
    const tampered = { ...hidden, data: btoa('tampered data') };

    for (const result of [await revealToken(hidden, otherKey), await revealToken(tampered, key)]) {
      expect(result.success).toBe(false);
      expect(!result.success && result.error).toBeInstanceOf(TokenStorageError);
      expect(!result.success && result.error.reason).toBe('crypto');
    }
  });

  it('exports the key as base64 and imports it back', async () => {
    const key = await createObfuscationKey();
    const encoded = await exportObfuscationKey(key);
    const imported = await importObfuscationKey(encoded);
    const hidden = await obfuscateToken(FAKE_TOKEN, key);

    expect(encoded).toMatch(/^[A-Za-z0-9+/]{43}=$/);
    expect(imported.success).toBe(true);
    expect(imported.success && (await revealToken(hidden, imported.data))).toEqual({
      success: true,
      data: FAKE_TOKEN,
    });
  });

  it.each(['not base64!', btoa('ten bytes!')])('refuses to import %j as a key', async (encoded) => {
    const imported = await importObfuscationKey(encoded);

    expect(imported.success).toBe(false);
    expect(!imported.success && imported.error.messageKey).toBe('errors.auth.storage');
  });
});
