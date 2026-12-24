import { renderHook, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { tag } from '../../../tests/support/sync-data';
import { getDb } from '@/shared/db/db';
import { useHasRecords } from './use-landing';

// D62, review F2: whether this device holds any user-data record, kept live for the landing. A
// read that fails counts as holding data, so the restore is never offered on a guess.

afterEach(async () => {
  vi.restoreAllMocks();
  await getDb().tags.clear();
});

describe('useHasRecords', () => {
  it('follows the records of this device', async () => {
    const { result } = renderHook(() => useHasRecords(getDb()));
    await waitFor(() => {
      expect(result.current).toBe(false);
    });

    await getDb().tags.put(tag('t-1', 'React'));

    await waitFor(() => {
      expect(result.current).toBe(true);
    });
  });

  it('counts a read that failed as data', async () => {
    vi.spyOn(getDb().tags, 'limit').mockImplementation(() => {
      throw new Error('Broken');
    });

    const { result } = renderHook(() => useHasRecords(getDb()));

    await waitFor(() => {
      expect(result.current).toBe(true);
    });
  });
});
