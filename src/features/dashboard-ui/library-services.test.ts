import { describe, expect, it } from 'vitest';
import { storedTokenClient, storedWriteClient } from '@/features/corpus/sync-clients';
import { STORED_GITHUB } from './library-services';

// T7.23: the page reads GitHub with the client of the stored token, and writes (a bulk unstar,
// its undo, the star of a saved repository) with the write client of the same token, which never
// retries a secondary limit in place: the shared write bucket pauses every writer for it.

describe('STORED_GITHUB', () => {
  it('reads with the stored token client and writes with the stored write client', () => {
    expect(STORED_GITHUB).toMatchObject({ rest: storedTokenClient, write: storedWriteClient });
  });
});
