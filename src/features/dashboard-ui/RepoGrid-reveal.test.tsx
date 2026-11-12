import { act } from '@testing-library/react';
import { beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest';
import { storedRepo } from '../../../tests/fixtures/corpus';
import { renderIn, scrollWindowTo, stubElementWidth } from '../../../tests/support/ui';
import { buildRepoViews, type RepoView } from '@/features/search/repo-view';
import { RepoGrid } from './RepoGrid';

// Try-out 2026-11-12: a repository opened from elsewhere (the sidebar's "Save a repository", the
// repository route of the popup's quick save) may sit far down the virtual grid, outside the DOM.
// Its card scrolls into view once for each opening, and again when the columns change under it.

const NOW = Date.parse('2026-11-03T12:00:00Z');

function views(count: number): readonly RepoView[] {
  return buildRepoViews(Array.from({ length: count }, (_, index) => storedRepo(index + 1)));
}

/** The `top` of every window scroll so far. */
function topsOf(scrollTo: ReturnType<typeof vi.fn>): readonly number[] {
  return scrollTo.mock.calls.map(([options]) => (options as { top: number }).top);
}

/**
 * The scrolls that move the page from its top, where every test starts: the virtualizer's own
 * scroll to its first offset (0) as it mounts moves nothing.
 */
function movesOf(scrollTo: ReturnType<typeof vi.fn>): readonly number[] {
  return topsOf(scrollTo).filter((top) => top !== 0);
}

/** A window scroll spy, on a page as tall as `height` (jsdom lays nothing out). */
function watchScrolls(height: number) {
  const scrollTo = vi.fn();
  vi.stubGlobal('scrollTo', scrollTo);
  const tall = vi.spyOn(Element.prototype, 'scrollHeight', 'get').mockReturnValue(height);
  onTestFinished(() => {
    tall.mockRestore();
  });
  return scrollTo;
}

/** The grid with `openId` open; `revealKey`: a new number for each opening from elsewhere. */
function grid(
  repos: readonly RepoView[],
  openId: number | null,
  revealKey: number | null = 1,
  mode: 'cards' | 'compact' = 'cards',
) {
  return <RepoGrid {...{ repos, mode, revealKey }} currentId={openId} onOpen={vi.fn()} now={NOW} />;
}

function resizeTo(width: number): void {
  stubElementWidth(width);
  act(() => {
    window.dispatchEvent(new Event('resize'));
  });
}

beforeEach(() => {
  stubElementWidth(954);
  scrollWindowTo(0);
});

describe('RepoGrid and the open card', () => {
  it('brings a card opened from elsewhere into view, once for each opening', () => {
    const scrollTo = watchScrolls(200_000);
    const repos = views(1000);
    const { rerender } = renderIn('en', grid(repos, repos[900]?.id ?? null));

    expect(Math.max(0, ...topsOf(scrollTo))).toBeGreaterThan(310 * 200);
    scrollTo.mockClear();

    rerender(grid(repos.toReversed(), repos[900]?.id ?? null));
    expect(movesOf(scrollTo)).toEqual([]);

    rerender(grid(repos.toReversed(), repos[900]?.id ?? null, 2));
    expect(movesOf(scrollTo).length).toBeGreaterThan(0);
  });

  // Code review L1: a card the user opens is in view already; the page never moves under the
  // pointer, even for a card the window's edge cuts.
  it('never scrolls for a card the user opened', () => {
    const scrollTo = watchScrolls(200_000);
    const repos = views(1000);
    const { rerender } = renderIn('en', grid(repos, repos[900]?.id ?? null, null));
    rerender(grid(repos, repos[3]?.id ?? null, null));

    expect(movesOf(scrollTo)).toEqual([]);
  });

  it('leaves a card opened from elsewhere where it is when it is in view', () => {
    const scrollTo = watchScrolls(200_000);
    const repos = views(1000);
    renderIn('en', grid(repos, repos[3]?.id ?? null));

    expect(movesOf(scrollTo)).toEqual([]);
  });

  // E2E run of 2026-11-12: the details pane that opens beside a wide list takes its room, so the
  // grid loses columns and the open card moves to a later row; the grid looks for it again.
  it('brings the open card into view again when the columns change right after it opened', () => {
    const scrollTo = watchScrolls(400_000);
    const repos = views(1000);
    renderIn('en', grid(repos, repos[900]?.id ?? null));
    const before = Math.max(0, ...topsOf(scrollTo));
    scrollTo.mockClear();

    resizeTo(300);

    expect(Math.max(0, ...topsOf(scrollTo))).toBeGreaterThan(before * 2);
  });

  // Code review L1: a later resize, the user browsing elsewhere meanwhile, moves nothing.
  it('never scrolls again on a later change of the columns', () => {
    const scrollTo = watchScrolls(400_000);
    const start = performance.now();
    const clock = vi.spyOn(performance, 'now').mockReturnValue(start);
    onTestFinished(() => {
      clock.mockRestore();
    });
    const repos = views(1000);
    renderIn('en', grid(repos, repos[900]?.id ?? null));
    scrollTo.mockClear();

    clock.mockReturnValue(start + 10_000);
    resizeTo(300);

    expect(movesOf(scrollTo)).toEqual([]);
  });

  it('brings a row opened from elsewhere into view in the compact list', () => {
    const scrollTo = watchScrolls(200_000);
    const repos = views(1000);
    renderIn('en', grid(repos, repos[900]?.id ?? null, 1, 'compact'));

    expect(Math.max(0, ...topsOf(scrollTo))).toBeGreaterThan(52 * 500);
  });
});
