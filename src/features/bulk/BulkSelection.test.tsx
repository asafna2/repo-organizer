import { act, fireEvent, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { storedRepo } from '../../../tests/fixtures/corpus';
import { plain, renderIn, scrollWindowTo, stubElementWidth } from '../../../tests/support/ui';
import { LibraryPane } from '@/features/dashboard-ui/LibraryPane';
import { useHashState } from '@/features/dashboard-ui/use-hash-state';
import { buildRepoViews, type RepoView } from '@/features/search/repo-view';
import type { ListMode } from '@/features/settings/settings-schema';
import { en } from '@/shared/i18n/en';
import { he } from '@/shared/i18n/he';

// FR-10, T6.08 (Main.dc.html): the bulk selection of the library. In selection mode a select box
// opens every card strip and every compact row; a click toggles, a Shift click selects the range
// from the anchor in the order on screen, "select all shown" takes the whole filtered list, and
// the bar counts and clears. A selected card or row takes the highlight (D50: selected is one of
// its three states). The selection lives above the virtual list, so it survives scrolling, and it
// drops what leaves the list shown. From the keyboard: Space on the focused item, Shift+Space,
// Escape. NFR-04, T2.20: outside selection mode no card or row has a select box, so a list that is
// only scrolled mounts none; the "Select" toggle, Space on the focused item or select all start
// the mode, which stays after Clear until the toggle ends it (and clears the selection).

const NOW = Date.parse('2026-11-03T12:00:00Z');

function viewsOf(count: number): readonly RepoView[] {
  return buildRepoViews(Array.from({ length: count }, (_, index) => storedRepo(index + 1)));
}

const VIEWS = viewsOf(6);

interface PaneProps {
  readonly views?: readonly RepoView[];
  readonly shown?: readonly RepoView[];
  readonly mode?: ListMode;
  readonly onOpen?: (id: number) => void;
}

function Pane({ views = VIEWS, shown = views, mode = 'cards', onOpen = vi.fn() }: PaneProps) {
  const { query, setQuery } = useHashState();
  return (
    <LibraryPane
      {...{ views, shown, query, setQuery, onOpen }}
      facets={[]}
      listMode={mode}
      onListModeChange={vi.fn()}
      openId={null}
      now={NOW}
      banner={null}
    />
  );
}

function box(id: number, label = 'Select'): HTMLElement {
  return screen.getByRole('checkbox', {
    name: (name) => plain(name) === `${label} example-user/repo-${String(id)}`,
  });
}

/** The select boxes of the cards and rows are role="checkbox" elements, not form controls. */
function isChecked(element: HTMLElement): boolean {
  return element.getAttribute('aria-checked') === 'true';
}

function checkedIds(): readonly number[] {
  return screen
    .getAllByRole('checkbox')
    .filter((element) => isChecked(element) && element.closest('li') !== null)
    .map((element) => Number(/repo-(\d+)$/u.exec(plain(element.getAttribute('aria-label')))?.[1]));
}

/** The "Select" toggle of the bulk area (selection mode). */
function modeToggle(name: string = en['bulk.mode']): HTMLElement {
  return screen.getByRole('button', { name });
}

function selecting(): boolean {
  return modeToggle().getAttribute('aria-pressed') === 'true';
}

/** The select boxes on the cards and rows (not "select all shown"). */
function itemBoxes(): readonly HTMLElement[] {
  return screen.queryAllByRole('checkbox').filter((element) => element.closest('li') !== null);
}

function bar(name: string = en['bulk.bar.label']): HTMLElement {
  return screen.getByRole('region', { name });
}

function navItem(index: number): HTMLElement {
  const item = document.querySelector<HTMLElement>(`[data-nav-index="${String(index)}"]`);
  if (item === null) {
    throw new Error(`no list item ${String(index)}`);
  }
  return item;
}

beforeEach(() => {
  stubElementWidth(1000);
  scrollWindowTo(0);
  vi.stubGlobal('scrollTo', vi.fn());
});

afterEach(() => {
  window.history.replaceState(null, '', '#');
});

describe('the bulk selection on the cards', () => {
  it('opens each card strip with a select box in selection mode; a click selects that card alone', () => {
    renderIn('en', <Pane />);
    fireEvent.click(modeToggle());
    expect(itemBoxes()).toHaveLength(6);

    fireEvent.click(box(2));

    expect(isChecked(box(2))).toBe(true);
    // Not a form control: a virtual list mounts dozens of them a frame while it scrolls (NFR-04).
    expect(box(2).tagName).toBe('SPAN');
    expect(box(2).closest('article')?.dataset.selected).toBe('true');
    expect(box(2).closest('[data-hl="selected"]')).not.toBeNull();
    expect(box(1).closest('article')?.hasAttribute('data-selected')).toBe(false);
    expect(plain(within(bar()).getByText(/selected$/u).textContent)).toBe('1 selected');
    expect(box(2).tabIndex).toBe(-1);
  });

  it('selects the range from the anchor with Shift, in the order on screen', () => {
    renderIn('en', <Pane />);
    fireEvent.click(modeToggle());

    fireEvent.click(box(2));
    fireEvent.click(box(5), { shiftKey: true });
    expect(checkedIds()).toEqual([2, 3, 4, 5]);

    // The range takes the state of the clicked one: a selected one clears the range.
    fireEvent.click(box(3), { shiftKey: true });
    expect(checkedIds()).toEqual([2]);
  });

  it('selects every repository shown, and clears the selection from the bar', () => {
    renderIn('en', <Pane />);

    fireEvent.click(screen.getByRole('checkbox', { name: en['bulk.selectAll'] }));
    expect(checkedIds()).toEqual([1, 2, 3, 4, 5, 6]);
    expect(within(bar()).getByText('6 selected')).toBeDefined();
    expect(
      screen.getByRole<HTMLInputElement>('checkbox', { name: en['bulk.selectAll'] }).checked,
    ).toBe(true);

    fireEvent.click(within(bar()).getByRole('button', { name: en['bulk.clear'] }));
    expect(checkedIds()).toEqual([]);
    expect(screen.queryByRole('region', { name: en['bulk.bar.label'] })).toBeNull();
  });

  it('keeps the selection while the cards scroll out of the window and back', () => {
    renderIn('en', <Pane views={viewsOf(300)} />);
    fireEvent.click(modeToggle());
    // Three columns: repository 4 opens the second row, which the window leaves.
    fireEvent.click(box(4));

    act(() => {
      scrollWindowTo(310 * 60);
    });
    expect(
      screen.queryByRole('checkbox', { name: (name) => plain(name).endsWith('repo-4') }),
    ).toBeNull();
    expect(within(bar()).getByText('1 selected')).toBeDefined();

    act(() => {
      scrollWindowTo(0);
    });
    expect(isChecked(box(4))).toBe(true);
  });

  it('drops the repositories that leave the list shown, and keeps the rest', () => {
    const { rerender } = renderIn('en', <Pane />);
    fireEvent.click(modeToggle());
    fireEvent.click(box(1));
    fireEvent.click(box(4));

    rerender(<Pane shown={VIEWS.slice(2)} />);

    expect(checkedIds()).toEqual([4]);
    expect(within(bar()).getByText('1 selected')).toBeDefined();
    rerender(<Pane />);
    expect(checkedIds()).toEqual([4]);
  });
});

describe('the bulk selection on the compact list', () => {
  it('opens each row with a select box in selection mode, and the selected row takes the highlight', () => {
    renderIn('en', <Pane mode="compact" />);
    fireEvent.click(modeToggle());

    fireEvent.click(box(3));

    const row = box(3).closest('li');
    expect(row?.dataset.selected).toBe('true');
    expect(row?.dataset.hl).toBe('selected');
    expect(box(1).closest('li')?.hasAttribute('data-selected')).toBe(false);
    expect(within(bar()).getByText('1 selected')).toBeDefined();
  });
});

describe('the bulk selection from the keyboard', () => {
  it('toggles the focused card with Space, selects a range with Shift+Space, clears on Escape', () => {
    const onOpen = vi.fn();
    renderIn('en', <Pane onOpen={onOpen} />);

    navItem(0).focus();
    fireEvent.keyDown(navItem(0), { key: ' ' });
    expect(checkedIds()).toEqual([1]);

    navItem(3).focus();
    fireEvent.keyDown(navItem(3), { key: ' ', shiftKey: true });
    expect(checkedIds()).toEqual([1, 2, 3, 4]);

    fireEvent.keyDown(navItem(3), { key: 'Escape' });
    expect(checkedIds()).toEqual([]);
    expect(onOpen).not.toHaveBeenCalled();
  });

  it('toggles a focused select box with Space, as a checkbox does', () => {
    renderIn('en', <Pane />);
    fireEvent.click(modeToggle());

    box(3).focus();
    fireEvent.keyDown(box(3), { key: ' ' });

    expect(checkedIds()).toEqual([3]);
  });

  it('works the same way on the compact list', () => {
    renderIn('en', <Pane mode="compact" />);

    navItem(1).focus();
    fireEvent.keyDown(navItem(1), { key: ' ' });
    fireEvent.keyDown(navItem(1), { key: 'ArrowDown' });
    fireEvent.keyDown(navItem(2), { key: ' ' });

    expect(checkedIds()).toEqual([2, 3]);
  });
});

describe('the bulk selection in Hebrew', () => {
  it('names the select boxes and counts in Hebrew', () => {
    renderIn('he', <Pane />);
    fireEvent.click(modeToggle(he['bulk.mode']));

    fireEvent.click(box(1, 'בחירת'));
    fireEvent.click(box(2, 'בחירת'));

    expect(within(bar(he['bulk.bar.label'])).getByText('שני ריפוזיטוריז נבחרו')).toBeDefined();
  });
});

describe('selection mode (NFR-04: a list that is only scrolled mounts no select box)', () => {
  it('shows no select box on the cards, the rows or the list header until it starts', () => {
    const { rerender } = renderIn('en', <Pane />);
    expect(itemBoxes()).toEqual([]);
    expect(selecting()).toBe(false);

    rerender(<Pane mode="compact" />);

    expect(itemBoxes()).toEqual([]);
    expect(document.querySelector('[data-select-column]')).toBeNull();
    fireEvent.click(modeToggle());
    expect(itemBoxes()).toHaveLength(6);
    expect(document.querySelector('[data-select-column]')).not.toBeNull();
  });

  it('starts with the toggle and ends with it, which also clears the selection', () => {
    renderIn('en', <Pane />);

    fireEvent.click(modeToggle());
    expect(selecting()).toBe(true);
    fireEvent.click(box(2));
    fireEvent.click(box(5));
    expect(checkedIds()).toEqual([2, 5]);

    fireEvent.click(modeToggle());

    expect(selecting()).toBe(false);
    expect(itemBoxes()).toEqual([]);
    expect(screen.queryByRole('region', { name: en['bulk.bar.label'] })).toBeNull();
    expect(navItem(1).closest('li')?.querySelector('[data-selected="true"]')).toBeNull();
  });

  it('stays after Clear selection, so the next pick needs no toggle', () => {
    renderIn('en', <Pane />);
    fireEvent.click(modeToggle());
    fireEvent.click(box(1));

    fireEvent.click(within(bar()).getByRole('button', { name: en['bulk.clear'] }));

    expect(selecting()).toBe(true);
    expect(itemBoxes()).toHaveLength(6);
    fireEvent.click(box(3));
    expect(checkedIds()).toEqual([3]);
  });

  it('starts with Space on the focused item, or with select all', () => {
    const { unmount } = renderIn('en', <Pane />);
    navItem(1).focus();
    fireEvent.keyDown(navItem(1), { key: ' ' });
    expect(selecting()).toBe(true);
    expect(checkedIds()).toEqual([2]);
    unmount();

    renderIn('en', <Pane mode="compact" />);
    fireEvent.click(screen.getByRole('checkbox', { name: en['bulk.selectAll'] }));
    expect(selecting()).toBe(true);
    expect(checkedIds()).toEqual([1, 2, 3, 4, 5, 6]);
  });
});
