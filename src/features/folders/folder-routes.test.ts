import { describe, expect, it } from 'vitest';
import { formatHash, parseHash } from '@/features/search/query-state';
import { DEFAULT_QUERY } from '@/features/search/query-state';
import { DUE_PAGE_ROUTE } from '@/features/follow-ups/due-route';
import { DUE_ROUTE } from '@/features/follow-ups/reminder-scheduler';
import { UNSORTED_ROUTE, folderRoute, libraryPageOf, repoPageRoute } from './folder-routes';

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

describe('the follow-up route (T5.07)', () => {
  it('reads #/due as the follow-up view, where a click on a reminder leads', () => {
    expect(libraryPageOf(DUE_PAGE_ROUTE)).toEqual({ kind: 'due' });
    expect(`#${DUE_PAGE_ROUTE}`).toBe(DUE_ROUTE);
    expect(libraryPageOf(parseHash(DUE_ROUTE).route)).toEqual({ kind: 'due' });
  });
});

// Security review M3: the injected UI sends deletions to `#/repo/<owner>/<name>`, which opens that
// repository's details. GitHub names may have dots, and the longest name fits the hash.
describe('the repository route', () => {
  it('reads #/repo/<owner>/<name>, dots and the longest names included', () => {
    const long = `${'o'.repeat(39)}/${'n'.repeat(100)}`;

    expect(libraryPageOf(parseHash('#/repo/example-org/next.js').route)).toEqual({
      kind: 'repo',
      fullName: 'example-org/next.js',
    });
    expect(libraryPageOf(parseHash(`#${repoPageRoute(long)}`).route)).toEqual({
      kind: 'repo',
      fullName: long,
    });
  });

  it('treats a route that names no repository as the library', () => {
    expect(libraryPageOf('/repo/example-org')).toEqual({ kind: 'library' });
    expect(libraryPageOf('/repo/example-org/atlas/issues')).toEqual({ kind: 'library' });
    expect(libraryPageOf('/repo/-bad/atlas')).toEqual({ kind: 'library' });
  });
});
