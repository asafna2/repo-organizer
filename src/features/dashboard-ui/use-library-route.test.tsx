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
