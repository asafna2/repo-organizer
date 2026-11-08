import { act, renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { storedRepo } from '../../../tests/fixtures/corpus';
import { buildRepoViews, indexUserData, type RepoView } from '@/features/search/repo-view';
import type { Repo } from '@/shared/db/types';
import { useTriageQueue } from './use-triage-queue';

// Phase 4 review M1: the card stays on its repository while new data comes in. A newer star sorts
// first; without the pin it took the card (and its focus) from under the user's typing. When the
// current repository leaves the queue, the one after it takes its place.

const NEWER = storedRepo(99, { starredAt: '2026-10-31T12:00:00Z' });

function viewsOf(repos: readonly Repo[]): readonly RepoView[] {
  return buildRepoViews(repos, indexUserData({}));
}

function render(views: readonly RepoView[]) {
  return renderHook(({ shown }) => useTriageQueue(shown), { initialProps: { shown: views } });
}

describe('useTriageQueue: the current repository keeps its card', () => {
  it('stays on the first repository when a newer one comes in above it', () => {
    const { result, rerender } = render(viewsOf([storedRepo(1), storedRepo(2)]));
    expect(result.current.current?.id).toBe(1);

    rerender({ shown: viewsOf([NEWER, storedRepo(1), storedRepo(2)]) });

    expect(result.current.current?.id).toBe(1);
    expect(result.current.position).toBe(2);
    expect(result.current.length).toBe(3);
  });

  it('goes on to the next repository when the current one leaves after a newer one came in', () => {
    const { result, rerender } = render(viewsOf([storedRepo(1), storedRepo(2), storedRepo(3)]));
    act(() => {
      result.current.next();
    });
    expect(result.current.current?.id).toBe(2);

    rerender({ shown: viewsOf([NEWER, storedRepo(1), storedRepo(2), storedRepo(3)]) });
    expect(result.current.current?.id).toBe(2);
    rerender({ shown: viewsOf([NEWER, storedRepo(1), storedRepo(3)]) });

    expect(result.current.current?.id).toBe(3);
    expect(result.current.position).toBe(3);
  });

  it('takes the next repository after a skip, and keeps it when a newer one comes in', () => {
    const { result, rerender } = render(viewsOf([storedRepo(1), storedRepo(2)]));
    act(() => {
      result.current.skip();
    });
    expect(result.current.current?.id).toBe(2);

    rerender({ shown: viewsOf([NEWER, storedRepo(1), storedRepo(2)]) });

    expect(result.current.current?.id).toBe(2);
  });
});
