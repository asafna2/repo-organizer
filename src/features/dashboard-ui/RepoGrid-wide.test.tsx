import { fireEvent, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { storedRepo } from '../../../tests/fixtures/corpus';
import { renderIn, scrollWindowTo, stubElementWidth } from '../../../tests/support/ui';
import { buildRepoViews, type RepoView } from '@/features/search/repo-view';
import { en } from '@/shared/i18n/en';
import type { CardState } from './grid-props';
import { RepoGrid } from './RepoGrid';

// D64 (S01, S5): the card grid can lay its first card over two columns (the new look's reminder
// of today) and draw actions beside each card's button. 954px wide: three columns of 306px with
// gaps of 18px, so the wide card is 630px and the second card starts at 648px.
const NOW = Date.parse('2026-11-03T12:00:00Z');

function views(count: number): readonly RepoView[] {
  return buildRepoViews(Array.from({ length: count }, (_, index) => storedRepo(index + 1)));
}

function items(): readonly HTMLElement[] {
  return within(screen.getByRole('list', { name: en['grid.label'] })).getAllByRole('listitem');
}

function navButton(index: number): HTMLElement | null {
  return document.querySelector(`[data-nav-index="${String(index)}"]`);
}

beforeEach(() => {
  stubElementWidth(954);
  scrollWindowTo(0);
  vi.stubGlobal('scrollTo', vi.fn());
});

describe('RepoGrid with a wide first card (D64)', () => {
  it('lays the first card over two columns when asked, and moves the focus by cells', () => {
    renderIn(
      'en',
      <RepoGrid
        repos={views(30)}
        mode="cards"
        currentId={null}
        onOpen={vi.fn()}
        now={NOW}
        wideFirst
      />,
    );

    const [first, second, third, fourth] = items();
    expect([first?.style.insetInlineStart, first?.style.inlineSize]).toEqual(['0px', '630px']);
    expect([second?.style.insetInlineStart, second?.style.insetBlockStart]).toEqual([
      '648px',
      '0px',
    ]);
    expect([third?.style.insetInlineStart, third?.style.insetBlockStart]).toEqual(['0px', '310px']);
    expect(fourth?.style.insetInlineStart).toBe('324px');
    expect(fourth?.style.inlineSize).toBe('306px');

    navButton(0)?.focus();
    fireEvent.keyDown(document.activeElement ?? document.body, { key: 'ArrowRight' });
    expect(document.activeElement).toBe(navButton(1));
    fireEvent.keyDown(document.activeElement ?? document.body, { key: 'ArrowDown' });
    expect(document.activeElement).toBe(navButton(4));
    fireEvent.keyDown(document.activeElement ?? document.body, { key: 'ArrowUp' });
    fireEvent.keyDown(document.activeElement ?? document.body, { key: 'ArrowLeft' });
    expect(document.activeElement).toBe(navButton(0));
    fireEvent.keyDown(document.activeElement ?? document.body, { key: 'ArrowDown' });
    expect(document.activeElement).toBe(navButton(2));
  });

  it('tells the card it is wide, and draws its actions after its button', () => {
    const renderCard = vi.fn((repo: RepoView, state: CardState) => (
      <article className={state.wide ? 'wide' : undefined}>{repo.name}</article>
    ));
    const renderActions = vi.fn(
      (repo: RepoView, state: { readonly tabbable: boolean; readonly focusItem: () => void }) => (
        <button type="button" tabIndex={state.tabbable ? 0 : -1} onClick={state.focusItem}>
          {`Act on ${repo.name}`}
        </button>
      ),
    );
    renderIn(
      'en',
      <RepoGrid
        repos={views(6)}
        mode="cards"
        currentId={null}
        onOpen={vi.fn()}
        now={NOW}
        wideFirst
        renderCard={renderCard}
        renderActions={renderActions}
      />,
    );

    // The last drawing of each card, once the list is measured (three columns).
    const wide = new Map(renderCard.mock.calls.map(([repo, state]) => [repo.id, state.wide]));
    expect([...wide.entries()].filter(([, isWide]) => isWide).map(([id]) => id)).toEqual([1]);
    const act = screen.getByRole('button', { name: 'Act on repo-3' });
    expect(act.closest('li')?.firstElementChild).toBe(navButton(2));
    expect(act.closest('li')?.lastElementChild).toBe(act);
    expect(act.tabIndex).toBe(-1);
    expect(screen.getByRole('button', { name: 'Act on repo-1' }).tabIndex).toBe(0);

    // An action puts its card in the tab order, where closing the details brings the focus back.
    fireEvent.click(act);
    expect(navButton(2)?.tabIndex).toBe(0);
    expect(navButton(0)?.tabIndex).toBe(-1);
  });

  it.each([
    ['cards', 2],
    ['compact', 16],
  ] as const)(
    'keeps a row the arrows reach above the room kept at the window foot, in %s (reviews F, Z)',
    (mode, presses) => {
      /** Where the window scrolls to as ArrowDown reaches a row out of view, with `scrollEnd`. */
      const scrolledTo = (scrollEnd?: number): number => {
        const scrollTo = vi.fn<(options: ScrollToOptions) => void>();
        vi.stubGlobal('scrollTo', scrollTo);
        const view = renderIn(
          'en',
          <RepoGrid
            {...{ repos: views(30), currentId: null, onOpen: vi.fn(), now: NOW, mode }}
            {...(scrollEnd === undefined ? {} : { scrollEnd })}
          />,
        );
        navButton(0)?.focus();
        for (let press = 0; press < presses; press += 1) {
          fireEvent.keyDown(document.activeElement ?? document.body, { key: 'ArrowDown' });
        }
        const top = scrollTo.mock.calls.at(-1)?.[0].top;
        view.unmount();
        return top ?? Number.NaN;
      };

      // jsdom lays nothing out: a page tall enough for the window to scroll.
      // eslint-disable-next-line functional/immutable-data -- jsdom has no layout, so no real height.
      Object.defineProperty(document.documentElement, 'scrollHeight', {
        value: 20_000,
        configurable: true,
      });
      try {
        const plain = scrolledTo();
        const kept = scrolledTo(74);
        expect(plain).toBeGreaterThan(0);
        expect(kept - plain).toBe(74);
      } finally {
        Reflect.deleteProperty(document.documentElement, 'scrollHeight');
      }
    },
  );

  it('puts each card it draws after its button, so Tab reaches the card before what it draws', () => {
    renderIn(
      'en',
      <RepoGrid
        repos={views(4)}
        mode="cards"
        currentId={null}
        onOpen={vi.fn()}
        now={NOW}
        wideFirst
        renderCard={(repo) => (
          <article>
            <button type="button">{`Inside ${repo.name}`}</button>
          </article>
        )}
      />,
    );

    // The wide card's own controls follow its button (review N), and so do a normal card's: the
    // button keeps one place whatever the card's width (review X).
    const [first, second] = items();
    expect(first?.firstElementChild).toBe(navButton(0));
    expect(navButton(0)?.nextElementSibling?.tagName).toBe('ARTICLE');
    expect(second?.firstElementChild).toBe(navButton(1));
    expect(navButton(1)?.nextElementSibling?.tagName).toBe('ARTICLE');
  });

  it('keeps the select box after the button in selection mode, a press or Space on each card (X)', () => {
    const onSelect = vi.fn();
    const onKey = vi.fn(
      (event: { readonly key: string; readonly target: EventTarget }) => event.key === ' ',
    );
    renderIn(
      'en',
      <RepoGrid
        {...{ repos: views(4), currentId: null, onOpen: vi.fn(), now: NOW }}
        mode="cards"
        wideFirst
        selection={{ ids: new Set<number>(), active: true, onSelect, onKey }}
        renderCard={(repo, state) => (
          <article className={state.wide ? 'wide' : undefined}>{state.lead}</article>
        )}
      />,
    );

    // The wide first card and a normal one alike (review AJ): Tab stops on the card's button only,
    // and its select box follows it, out of the tab order.
    const cards = items().slice(0, 2);
    expect(cards.map((item) => item.querySelector('article')?.className)).toEqual(['wide', '']);
    for (const [index, item] of cards.entries()) {
      const parts = Array.from(item.querySelectorAll('button, [role="checkbox"]'));
      expect(parts.map((part) => part.getAttribute('role') ?? part.tagName)).toEqual([
        'BUTTON',
        'checkbox',
      ]);
      expect(parts[0]).toBe(navButton(index));
      expect((parts[1] as HTMLElement | undefined)?.tabIndex).toBe(-1);
      fireEvent.click(parts[1] ?? document.body);
      expect(onSelect).toHaveBeenLastCalledWith(index + 1, false);
      fireEvent.keyDown(navButton(index) ?? document.body, { key: ' ' });
      expect(onKey).toHaveBeenCalledTimes(index + 1);
      expect(onKey.mock.lastCall?.[0].target).toBe(navButton(index));
    }
  });

  it("keeps main's order for today's cards: the card, then its button over it", () => {
    renderIn(
      'en',
      <RepoGrid repos={views(4)} mode="cards" currentId={null} onOpen={vi.fn()} now={NOW} />,
    );

    const [first] = items();
    expect(first?.firstElementChild?.tagName).toBe('ARTICLE');
    expect(first?.lastElementChild).toBe(navButton(0));
  });

  it('keeps the focus on a card that turns wide or back as the columns change (review X)', () => {
    const grid = (wideFirst: boolean) => (
      <RepoGrid
        {...{ repos: views(6), currentId: null, onOpen: vi.fn(), now: NOW, wideFirst }}
        mode="cards"
        renderCard={(repo, state) => (
          <article className={state.wide ? 'wide' : 'normal'}>{repo.name}</article>
        )}
      />
    );
    const view = renderIn('en', grid(true));
    const button = navButton(0);
    button?.focus();
    expect(button?.nextElementSibling?.className).toBe('wide');

    // Beside the details the grid has one column less: the card is a normal one, then wide again.
    view.rerender(grid(false));
    expect(navButton(0)).toBe(button);
    expect(button?.nextElementSibling?.className).toBe('normal');
    view.rerender(grid(true));
    expect(navButton(0)).toBe(button);
    expect(button?.nextElementSibling?.className).toBe('wide');
    expect(document.activeElement).toBe(button);
  });

  it('tells a card the pointer is over it, and no card once the pointer leaves the list (N6)', () => {
    const renderActions = vi.fn((repo: RepoView, state: CardState) =>
      state.hovered ? <span>{`Over ${repo.name}`}</span> : null,
    );
    renderIn(
      'en',
      <RepoGrid
        repos={views(6)}
        mode="cards"
        currentId={null}
        onOpen={vi.fn()}
        now={NOW}
        renderActions={renderActions}
      />,
    );
    expect(screen.queryByText(/^Over /u)).toBeNull();

    const article = navButton(4)?.closest('li')?.querySelector('article');
    fireEvent.pointerOver(article ?? document.body);
    expect(screen.getByText('Over repo-5')).toBeTruthy();
    fireEvent.pointerOver(navButton(1) ?? document.body);
    expect(screen.queryByText('Over repo-5')).toBeNull();
    expect(screen.getByText('Over repo-2')).toBeTruthy();
    fireEvent.pointerLeave(screen.getByRole('list', { name: en['grid.label'] }));
    expect(screen.queryByText(/^Over /u)).toBeNull();
  });

  it('listens for the pointer only when it draws actions', () => {
    const renderCard = vi.fn((repo: RepoView, state: CardState) => (
      <article className={state.hovered ? 'over' : undefined}>{repo.name}</article>
    ));
    renderIn(
      'en',
      <RepoGrid
        repos={views(3)}
        mode="cards"
        currentId={null}
        onOpen={vi.fn()}
        now={NOW}
        renderCard={renderCard}
      />,
    );

    fireEvent.pointerOver(navButton(1) ?? document.body);
    expect(document.querySelector('.over')).toBeNull();
  });
});
