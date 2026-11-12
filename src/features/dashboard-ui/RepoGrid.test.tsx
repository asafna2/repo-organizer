import { act, fireEvent, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest';
import { storedRepo } from '../../../tests/fixtures/corpus';
import { plain, renderIn, scrollWindowTo, stubElementWidth } from '../../../tests/support/ui';
import { buildRepoViews, type RepoView } from '@/features/search/repo-view';
import { en } from '@/shared/i18n/en';
import { RepoGrid } from './RepoGrid';

const NOW = Date.parse('2026-11-03T12:00:00Z');

function views(count: number): readonly RepoView[] {
  return buildRepoViews(Array.from({ length: count }, (_, index) => storedRepo(index + 1)));
}

function items(): readonly HTMLElement[] {
  return within(screen.getByRole('list', { name: en['grid.label'] })).getAllByRole('listitem');
}

function positions(): readonly number[] {
  return items().map((item) => Number(item.getAttribute('aria-posinset')));
}

function navButton(index: number): HTMLElement | null {
  return document.querySelector(`[data-nav-index="${String(index)}"]`);
}

beforeEach(() => {
  stubElementWidth(954);
  scrollWindowTo(0);
  vi.stubGlobal('scrollTo', vi.fn());
});

describe('RepoGrid in card mode (D52)', () => {
  it('puts only the visible cards and a buffer in the DOM, out of 1,000', () => {
    renderIn(
      'en',
      <RepoGrid repos={views(1000)} mode="cards" currentId={null} onOpen={vi.fn()} now={NOW} />,
    );

    const shown = items();
    expect(shown.length).toBeGreaterThanOrEqual(6);
    expect(shown.length).toBeLessThanOrEqual(24);
    expect(shown.every((item) => item.getAttribute('aria-setsize') === '1000')).toBe(true);
    expect(positions()[0]).toBe(1);
  });

  it('moves the window of cards as the page scrolls, still bounded', () => {
    renderIn(
      'en',
      <RepoGrid repos={views(1000)} mode="cards" currentId={null} onOpen={vi.fn()} now={NOW} />,
    );

    act(() => {
      scrollWindowTo(310 * 100);
    });

    // The first row holds the card in the tab order, which always stays rendered (review H2).
    expect(Math.min(...positions().filter((position) => position > 3))).toBeGreaterThan(250);
    expect(items().length).toBeLessThanOrEqual(24 + 3);
  });

  it('lays the cards out in as many columns as the width allows, and follows a resize', () => {
    renderIn(
      'en',
      <RepoGrid repos={views(40)} mode="cards" currentId={null} onOpen={vi.fn()} now={NOW} />,
    );

    const [first, second, , fourth] = items();
    expect(first?.style.insetInlineStart).toBe('0px');
    expect(second?.style.insetInlineStart).toBe('324px');
    expect(fourth?.style.insetInlineStart).toBe('0px');
    expect(fourth?.style.insetBlockStart).toBe('310px');

    stubElementWidth(1272);
    act(() => {
      window.dispatchEvent(new Event('resize'));
    });

    const fourthAfter = items()[3];
    expect(fourthAfter?.style.insetBlockStart).toBe('0px');
    expect(fourthAfter?.style.insetInlineStart).toBe('967.5px');
  });

  it('moves the focus between cards with the arrows, right to left in Hebrew', () => {
    renderIn(
      'he',
      <RepoGrid repos={views(30)} mode="cards" currentId={null} onOpen={vi.fn()} now={NOW} />,
    );
    navButton(0)?.focus();

    fireEvent.keyDown(document.activeElement ?? document.body, { key: 'ArrowLeft' });
    expect(document.activeElement).toBe(navButton(1));

    fireEvent.keyDown(document.activeElement ?? document.body, { key: 'ArrowDown' });
    expect(document.activeElement).toBe(navButton(4));

    fireEvent.keyDown(document.activeElement ?? document.body, { key: 'ArrowRight' });
    expect(document.activeElement).toBe(navButton(3));
  });

  it('keeps one card in the tab order and reaches the last card with End', () => {
    renderIn(
      'en',
      <RepoGrid repos={views(500)} mode="cards" currentId={null} onOpen={vi.fn()} now={NOW} />,
    );
    const tabbable = () => items().filter((item) => item.querySelector('[tabindex="0"]') !== null);
    expect(tabbable()).toHaveLength(1);
    navButton(0)?.focus();

    fireEvent.keyDown(document.activeElement ?? document.body, { key: 'End' });

    expect(document.activeElement).toBe(navButton(499));
    expect(tabbable()).toHaveLength(1);
  });

  // Review H2: the item in the tab order stays rendered, so Tab always reaches the list.
  it('keeps a card in the tab order after the page scrolls far, the focus elsewhere', () => {
    renderIn(
      'en',
      <RepoGrid repos={views(1000)} mode="cards" currentId={null} onOpen={vi.fn()} now={NOW} />,
    );

    act(() => {
      scrollWindowTo(310 * 100);
    });

    const list = screen.getByRole('list', { name: en['grid.label'] });
    expect(list.querySelector('[tabindex="0"]')).not.toBeNull();
  });

  it('keeps the card the focus left in the tab order when the window moves away from it', () => {
    renderIn(
      'en',
      <>
        <button type="button">outside</button>
        <RepoGrid repos={views(300)} mode="cards" currentId={null} onOpen={vi.fn()} now={NOW} />
      </>,
    );
    navButton(0)?.focus();
    for (let step = 0; step < 10; step += 1) {
      fireEvent.keyDown(document.activeElement ?? document.body, { key: 'ArrowDown' });
    }
    expect(document.activeElement).toBe(navButton(30));

    screen.getByRole('button', { name: 'outside' }).focus();
    act(() => {
      scrollWindowTo(0);
    });

    expect(navButton(30)?.getAttribute('tabindex')).toBe('0');
  });

  it('follows the focused repo, not its position, when a sync inserts repos before it', () => {
    const stored = Array.from({ length: 30 }, (_, index) => storedRepo(index + 1));
    const { rerender } = renderIn(
      'en',
      <RepoGrid
        repos={buildRepoViews(stored)}
        mode="cards"
        currentId={null}
        onOpen={vi.fn()}
        now={NOW}
      />,
    );
    navButton(0)?.focus();
    fireEvent.keyDown(document.activeElement ?? document.body, { key: 'ArrowRight' });
    fireEvent.keyDown(document.activeElement ?? document.body, { key: 'ArrowRight' });
    expect(document.activeElement).toBe(navButton(2));

    rerender(
      <RepoGrid
        repos={buildRepoViews([storedRepo(101), storedRepo(102), ...stored])}
        mode="cards"
        currentId={null}
        onOpen={vi.fn()}
        now={NOW}
      />,
    );

    expect(navButton(4)?.getAttribute('tabindex')).toBe('0');
    expect(navButton(2)?.getAttribute('tabindex')).toBe('-1');
  });

  it('starts the tab order over at the first card when the query changes', () => {
    const repos = views(30);
    const { rerender } = renderIn(
      'en',
      <RepoGrid
        repos={repos}
        mode="cards"
        currentId={null}
        onOpen={vi.fn()}
        now={NOW}
        resetKey="q=a"
      />,
    );
    navButton(0)?.focus();
    fireEvent.keyDown(document.activeElement ?? document.body, { key: 'ArrowDown' });
    expect(navButton(3)?.getAttribute('tabindex')).toBe('0');

    rerender(
      <RepoGrid
        repos={repos.slice(1)}
        mode="cards"
        currentId={null}
        onOpen={vi.fn()}
        now={NOW}
        resetKey="q=ab"
      />,
    );

    expect(navButton(0)?.getAttribute('tabindex')).toBe('0');
  });

  it('opens a card with a click or Enter and marks the open card as current', () => {
    const onOpen = vi.fn();
    const repos = views(10);
    renderIn(
      'en',
      <RepoGrid
        repos={repos}
        mode="cards"
        currentId={repos[2]?.id ?? null}
        onOpen={onOpen}
        now={NOW}
      />,
    );

    fireEvent.click(
      screen.getByRole('button', {
        name: (name) => plain(name) === 'Show the details of example-user/repo-2',
      }),
    );

    expect(onOpen).toHaveBeenCalledWith(2);
    // Review M3: on the button that takes the focus, so the open state is heard on focus.
    expect(navButton(2)?.getAttribute('aria-current')).toBe('true');
    expect(navButton(1)?.hasAttribute('aria-current')).toBe(false);
    expect(screen.getAllByRole('article').some((card) => card.hasAttribute('aria-current'))).toBe(
      false,
    );
  });

  // Try-out 2026-11-12: the open card is unmistakable. Its strip takes the active state (D50) and
  // its frame is twice as thick, a cue that is not a color; aria-current stays on its button.
  it('paints the open card in the active state, with a thicker frame', () => {
    const repos = views(10);
    renderIn(
      'en',
      <RepoGrid
        repos={repos}
        mode="cards"
        currentId={repos[2]?.id ?? null}
        onOpen={vi.fn()}
        now={NOW}
      />,
    );

    const active = screen
      .getAllByRole('article')
      .filter((card) => card.getAttribute('data-state') === 'active');
    expect(active).toHaveLength(1);
    const [card] = active;
    expect(card?.textContent).toContain('repo-3');
    expect(card?.querySelector('[data-hl="active"]')).not.toBeNull();
    expect(card?.className).toContain('border-[3px]');
    expect(card?.hasAttribute('aria-current')).toBe(false);
    expect(navButton(2)?.getAttribute('aria-current')).toBe('true');
  });

  it('brings a card opened from elsewhere into view, once for each opening', () => {
    const scrollTo = vi.fn();
    vi.stubGlobal('scrollTo', scrollTo);
    // jsdom lays nothing out: the page gets the height of the grid, so a scroll is not cut to 0.
    const height = vi.spyOn(Element.prototype, 'scrollHeight', 'get').mockReturnValue(200_000);
    onTestFinished(() => {
      height.mockRestore();
    });
    const repos = views(1000);
    const { rerender } = renderIn(
      'en',
      <RepoGrid
        repos={repos}
        mode="cards"
        currentId={repos[900]?.id ?? null}
        onOpen={vi.fn()}
        now={NOW}
      />,
    );

    const tops = () => scrollTo.mock.calls.map(([options]) => (options as { top: number }).top);
    expect(Math.max(0, ...tops())).toBeGreaterThan(310 * 200);
    scrollTo.mockClear();

    rerender(
      <RepoGrid
        repos={repos.toReversed()}
        mode="cards"
        currentId={repos[900]?.id ?? null}
        onOpen={vi.fn()}
        now={NOW}
      />,
    );

    expect(scrollTo).not.toHaveBeenCalled();
  });

  // E2E run of 2026-11-12: the details pane that opens beside a wide list takes its room, so the
  // grid loses columns and the open card moves to a later row; the grid looks for it again.
  it('brings the open card into view again when the columns change under it', () => {
    const scrollTo = vi.fn();
    vi.stubGlobal('scrollTo', scrollTo);
    const height = vi.spyOn(Element.prototype, 'scrollHeight', 'get').mockReturnValue(400_000);
    onTestFinished(() => {
      height.mockRestore();
    });
    const repos = views(1000);
    renderIn(
      'en',
      <RepoGrid
        repos={repos}
        mode="cards"
        currentId={repos[900]?.id ?? null}
        onOpen={vi.fn()}
        now={NOW}
      />,
    );
    const tops = () => scrollTo.mock.calls.map(([options]) => (options as { top: number }).top);
    const before = Math.max(0, ...tops());
    scrollTo.mockClear();

    stubElementWidth(300);
    act(() => {
      window.dispatchEvent(new Event('resize'));
    });

    expect(Math.max(0, ...tops())).toBeGreaterThan(before * 2);
  });
});

describe('RepoGrid in compact mode (D52)', () => {
  it('puts only the visible rows and a buffer in the DOM, out of 1,000', () => {
    renderIn(
      'en',
      <RepoGrid repos={views(1000)} mode="compact" currentId={null} onOpen={vi.fn()} now={NOW} />,
    );

    expect(items().length).toBeGreaterThanOrEqual(10);
    expect(items().length).toBeLessThanOrEqual(45);

    act(() => {
      scrollWindowTo(52 * 600);
    });

    // The first row is the one in the tab order, which always stays rendered (review H2).
    expect(Math.min(...positions().filter((position) => position > 1))).toBeGreaterThan(550);
    expect(items().length).toBeLessThanOrEqual(45 + 1);
    const list = screen.getByRole('list', { name: en['grid.label'] });
    expect(list.querySelector('[tabindex="0"]')).not.toBeNull();
  });

  it('moves the focus between rows with up and down only', () => {
    renderIn(
      'en',
      <RepoGrid repos={views(30)} mode="compact" currentId={null} onOpen={vi.fn()} now={NOW} />,
    );
    navButton(0)?.focus();

    fireEvent.keyDown(document.activeElement ?? document.body, { key: 'ArrowDown' });
    expect(document.activeElement).toBe(navButton(1));

    fireEvent.keyDown(document.activeElement ?? document.body, { key: 'ArrowRight' });
    expect(document.activeElement).toBe(navButton(1));
  });

  it('marks the open row as current', () => {
    const repos = views(5);
    renderIn(
      'en',
      <RepoGrid
        repos={repos}
        mode="compact"
        currentId={repos[0]?.id ?? null}
        onOpen={vi.fn()}
        now={NOW}
      />,
    );

    expect(navButton(0)?.getAttribute('aria-current')).toBe('true');
    expect(navButton(1)?.hasAttribute('aria-current')).toBe(false);
  });

  // Try-out 2026-11-12: the open row takes the active state (D50) and a bar at its start.
  it('paints the open row in the active state, with a bar at its start', () => {
    const repos = views(5);
    renderIn(
      'en',
      <RepoGrid
        repos={repos}
        mode="compact"
        currentId={repos[0]?.id ?? null}
        onOpen={vi.fn()}
        now={NOW}
      />,
    );

    expect(navButton(0)?.closest('li')?.getAttribute('data-state')).toBe('active');
    expect(navButton(0)?.getAttribute('data-hl')).toBe('active');
    expect(navButton(0)?.className).toContain('border-s-4');
    expect(navButton(1)?.closest('li')?.hasAttribute('data-state')).toBe(false);
    expect(navButton(1)?.hasAttribute('data-hl')).toBe(false);
  });
});
