// Try-out 2026-11-12: a repository saved from the popup opens in the dashboard with a "just saved"
// mark in its route, so its details say so. The mark is a query parameter of the hash, never
// stored: a filter typed on the route drops it, as it drops the visit mark.
import { describe, expect, it } from 'vitest';
import { parseHash } from '@/features/search/query-state';
import { savedMarkOf, savedRepoRoute, withoutSavedMark } from './saved-mark';

// Code review M1: the details read the mark once; the hash then loses it and keeps the rest.
describe('withoutSavedMark', () => {
  it('takes the mark off a hash and keeps its other parameters in order', () => {
    expect(withoutSavedMark('#/repo/example-org/atlas?saved=new&at=12')).toBe(
      '#/repo/example-org/atlas?at=12',
    );
    expect(withoutSavedMark('#/repo/example-org/atlas?q=maps&saved=exists&at=12')).toBe(
      '#/repo/example-org/atlas?q=maps&at=12',
    );
    expect(withoutSavedMark('#/repo/example-org/atlas?saved=new')).toBe('#/repo/example-org/atlas');
  });

  it('leaves a hash without the mark as it is', () => {
    expect(withoutSavedMark('#/repo/example-org/atlas?at=12')).toBe(
      '#/repo/example-org/atlas?at=12',
    );
    expect(withoutSavedMark('#/due')).toBe('#/due');
  });
});

describe('savedRepoRoute', () => {
  it('is the repository route with the mark of a new save or of one already there', () => {
    expect(savedRepoRoute('example-org/atlas', 'new')).toBe('#/repo/example-org/atlas?saved=new');
    expect(savedRepoRoute('Example-Org/next.js', 'exists')).toBe(
      '#/repo/Example-Org/next.js?saved=exists',
    );
  });
});

describe('savedMarkOf', () => {
  it('reads the mark of a hash, next to a visit mark in either order', () => {
    expect(savedMarkOf('#/repo/example-org/atlas?saved=new&at=12')).toBe('new');
    expect(savedMarkOf('#/repo/example-org/atlas?at=12&saved=exists')).toBe('exists');
  });

  it('is null without a mark, or with one it does not know', () => {
    expect(savedMarkOf('#/repo/example-org/atlas')).toBeNull();
    expect(savedMarkOf('#/repo/example-org/atlas?at=12')).toBeNull();
    expect(savedMarkOf('#/repo/example-org/atlas?saved=')).toBeNull();
    expect(savedMarkOf('#/repo/example-org/atlas?saved=NEW')).toBeNull();
    expect(savedMarkOf('#/repo/example-org/atlas?saved=<b>')).toBeNull();
    expect(savedMarkOf('')).toBeNull();
  });

  it('leaves the route and the query of the library as they are', () => {
    expect(parseHash('#/repo/example-org/atlas?saved=new&at=12')).toEqual(
      parseHash('#/repo/example-org/atlas'),
    );
  });
});
