import { describe, expect, it } from 'vitest';
import { setupTestDb } from '../../../tests/support/corpus-sync';
import { createDb } from '@/shared/db/db';
import { loadDeviceId } from './device-id';

const testDb = setupTestDb();

describe('loadDeviceId', () => {
  it('creates a random id once and stores it in the meta table', async () => {
    const id = await loadDeviceId(testDb());

    expect(id).toMatch(/^[0-9a-f-]{36}$/u);
    expect(await testDb().meta.get('deviceId')).toEqual({ key: 'deviceId', value: id });
  });

  it('returns the stored id on later calls, also from another connection', async () => {
    let made = 0;
    const newId = () => {
      made += 1;
      return `device-${String(made)}`;
    };

    const first = await loadDeviceId(testDb(), newId);
    const again = await loadDeviceId(testDb(), newId);
    const other = createDb(testDb().name);
    const fromOther = await loadDeviceId(other, newId);
    other.close();

    expect([first, again, fromOther]).toEqual(['device-1', 'device-1', 'device-1']);
    expect(made).toBe(1);
  });

  it('gives two calls at the same time the same id', async () => {
    let made = 0;
    const newId = () => {
      made += 1;
      return `device-${String(made)}`;
    };

    const ids = await Promise.all([loadDeviceId(testDb(), newId), loadDeviceId(testDb(), newId)]);

    expect(ids).toEqual(['device-1', 'device-1']);
  });

  it('replaces a stored value that is not a valid id', async () => {
    await testDb().meta.put({ key: 'deviceId', value: '' });

    expect(await loadDeviceId(testDb(), () => 'device-new')).toBe('device-new');
    expect(await testDb().meta.get('deviceId')).toEqual({ key: 'deviceId', value: 'device-new' });
  });
});
