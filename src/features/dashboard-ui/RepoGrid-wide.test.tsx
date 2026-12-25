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
    expect(act.previousElementSibling).toBe(navButton(2));
    expect(act.tabIndex).toBe(-1);
    expect(screen.getByRole('button', { name: 'Act on repo-1' }).tabIndex).toBe(0);

    // An action puts its card in the tab order, where closing the details brings the focus back.
    fireEvent.click(act);
    expect(navButton(2)?.tabIndex).toBe(0);
    expect(navButton(0)?.tabIndex).toBe(-1);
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
