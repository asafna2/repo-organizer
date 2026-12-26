import { act, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { useLibraryRoute } from './use-library-route';

// The moves between the library's views. Phase 4 review M6: a view switch ends the "not in any
// list" filter, like the other view filters. Review L6: the unsorted view starts from no other
// filter and no search text, so its count is the sidebar's and the queue's; the sort stays.

function at(hash: string) {
  window.history.replaceState(null, '', hash);
  return renderHook(() => useLibraryRoute());
}

afterEach(() => {
  window.history.replaceState(null, '', '#');
});

describe('useLibraryRoute: view switches', () => {
  it('ends the "not in any list" filter when another library view is chosen', () => {
    const { result } = at('#/?lang=Go&nolist=1');

    act(() => {
      result.current.selectScope('starred');
    });

    expect(window.location.hash).toBe('#/?source=starred&lang=Go');
  });

  it('ends it when an owner is chosen', () => {
    const { result } = at('#/?nolist=1');

    act(() => {
      result.current.selectOwner('example-org');
    });

    expect(window.location.hash).toBe('#/?owner=example-org');
  });

  it('opens the unsorted view with no other filter and no search text, keeping the sort', () => {
    const { result } = at('#/?q=maps&sort=name&lang=Go&archived=only&tags=t1&nolist=1');

    act(() => {
      result.current.showUnsorted();
    });

    expect(window.location.hash).toBe('#/?sort=name&unsorted=1');
  });
});

// Try-out 2026-11-08: the sidebar's tags (Main.dc.html `secTags`) are a view like an owner. One
// tag leaves the other views (as the design's setNav does) and keeps the search, the sort and the
// other filters; another view ends it; clearing it keeps the place and the rest of the query.
describe('useLibraryRoute: tags', () => {
  it('shows one tag, leaving the library view, the owner and the lists filter', () => {
    const { result } = at('#/?q=maps&sort=name&source=starred&lang=Go&owner=example-org&nolist=1');

    act(() => {
      result.current.selectTag('t1');
    });

    expect(window.location.hash).toBe('#/?q=maps&sort=name&lang=Go&tags=t1');
  });

  it('shows one tag instead of several, and from a folder goes back to the library', () => {
    const { result } = at('#/folders/f1?tags=t2,t3&tagmode=all&untagged=1');

    act(() => {
      result.current.selectTag('t1');
    });

    expect(window.location.hash).toBe('#/?tags=t1');
  });

  it('marks no library view while a tag is shown', () => {
    const { result } = at('#/?tags=t1');

    expect(result.current.scope).toBeNull();
  });

  it('clears the tag and keeps the rest of the query', () => {
    const { result } = at('#/?q=maps&lang=Go&tags=t1&tagmode=all&untagged=1');

    act(() => {
      result.current.clearTags();
    });

    expect(window.location.hash).toBe('#/?q=maps&lang=Go');
    expect(result.current.scope).toBe('all');
  });

  it('ends the tag when a library view or an owner is chosen', () => {
    const { result } = at('#/?lang=Go&tags=t1');

    act(() => {
      result.current.selectScope('starred');
    });
    expect(window.location.hash).toBe('#/?source=starred&lang=Go');

    const owner = at('#/?tags=t1');
    act(() => {
      owner.result.current.selectOwner('example-org');
    });
    expect(window.location.hash).toBe('#/?owner=example-org');
  });
});

describe('useLibraryRoute: a repository route', () => {
  it('leaves it for the library under it, with the same query and no visit mark (review W)', () => {
    const { result } = at('#/repo/example-org/missing?lang=Go&at=5');
    expect(result.current.page).toEqual({ kind: 'repo', fullName: 'example-org/missing' });

    act(() => {
      result.current.leaveRepo();
    });

    expect(window.location.hash).toBe('#/?lang=Go');
    expect(result.current.page).toEqual({ kind: 'library' });
  });
});
