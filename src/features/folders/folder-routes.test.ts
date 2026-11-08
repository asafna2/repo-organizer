import { describe, expect, it } from 'vitest';
import { formatHash, parseHash } from '@/features/search/query-state';
import { DEFAULT_QUERY } from '@/features/search/query-state';
import { UNSORTED_ROUTE, folderRoute, libraryPageOf } from './folder-routes';

// T4.07, T4.08: the library's routes in the hash: `#/folders/:id` opens a folder, `#/unsorted` the
// triage queue, and anything else is the library itself.

describe('library routes', () => {
  it('reads a folder route, which survives the hash round trip', () => {
    const id = '3f2b8a54-1c7d-4e0b-9a51-77c2e7a0d6f1';
    const hash = formatHash(folderRoute(id), DEFAULT_QUERY);

    expect(hash).toBe(`#/folders/${id}`);
    expect(libraryPageOf(parseHash(hash).route)).toEqual({ kind: 'folder', id });
  });

  it('reads the triage queue', () => {
    expect(libraryPageOf(UNSORTED_ROUTE)).toEqual({ kind: 'triage' });
  });

  it('treats any other route as the library', () => {
    expect(libraryPageOf('/')).toEqual({ kind: 'library' });
    expect(libraryPageOf('/folders/')).toEqual({ kind: 'library' });
    expect(libraryPageOf('/folders/a/b')).toEqual({ kind: 'library' });
    expect(libraryPageOf('/elsewhere')).toEqual({ kind: 'library' });
  });
});
