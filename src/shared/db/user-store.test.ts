import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { setupTestDb } from '../../../tests/support/corpus-sync';
import { createTagStore } from '@/features/tags/tag-store';
import { createLogger } from '@/shared/logger';
import { ok } from '@/shared/result';
import { guardedWrite, userStoreContext } from './user-store';

const testDb = setupTestDb();

describe('userStoreContext', () => {
  it('makes random ids and a device id when no dependencies are given', async () => {
    const created = await createTagStore(testDb()).create('defaults');

    expect(created.success && created.data.id).toMatch(/^[0-9a-f-]{36}$/u);
    expect(created.success && created.data.deviceId).toMatch(/^[0-9a-f-]{36}$/u);
  });
});

describe('guardedWrite', () => {
  it('passes the result of the operation through', async () => {
    const ctx = userStoreContext(testDb());

    expect(await guardedWrite(ctx, 'test.ok', () => Promise.resolve(ok(7)))).toEqual(ok(7));
  });

  it('turns a failed record schema into an invalid error, logged without values', async () => {
    const logger = createLogger({ dev: false });
    const ctx = userStoreContext(testDb(), { logger });

    const result = await guardedWrite(ctx, 'test.invalid', () =>
      Promise.resolve(ok(z.object({ secret: z.number() }).parse({ secret: 'private text' }))),
    );

    expect(result).toEqual({
      success: false,
      error: { code: 'invalid', messageKey: 'errors.userData.invalid' },
    });
    expect(logger.entries()).toEqual([
      expect.objectContaining({
        level: 'warn',
        context: { operation: 'test.invalid', reason: 'invalid' },
      }),
    ]);
    expect(JSON.stringify(logger.entries())).not.toContain('private text');
  });

  it('turns a database failure into a storage error', async () => {
    const ctx = userStoreContext(testDb(), { logger: createLogger({ dev: false }) });
    testDb().close();

    const result = await guardedWrite(ctx, 'test.storage', async () => {
      await testDb().tags.put({
        id: 'tag-1',
        name: 'x',
        normalized: 'x',
        color: null,
        updatedAt: '2026-11-03T10:00:00.000Z',
        deletedAt: null,
        deviceId: 'device-test',
      });
      return ok(undefined);
    });

    expect(result).toEqual({
      success: false,
      error: { code: 'storage', messageKey: 'errors.userData.storage' },
    });
  });
});
