import { act, fireEvent, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { renderIn } from '../../../tests/support/ui';
import { en } from '@/shared/i18n/en';
import { he } from '@/shared/i18n/he';
import { EmptyState } from './EmptyState';
import { SearchBox } from './SearchBox';
import { SortMenu } from './SortMenu';
import { ViewModeToggle } from './ViewModeToggle';

afterEach(() => {
  vi.useRealTimers();
});

describe('SearchBox', () => {
  it('is a labelled search field that reports the text once typing pauses', () => {
    vi.useFakeTimers();
    const onChange = vi.fn();
    renderIn('en', <SearchBox value="" onChange={onChange} />);
    const field = screen.getByRole('searchbox', { name: en['search.label'] });

    fireEvent.change(field, { target: { value: 'cat' } });
    fireEvent.change(field, { target: { value: 'catalog' } });
    expect(onChange).not.toHaveBeenCalled();

    act(() => {
      vi.advanceTimersByTime(300);
    });
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenCalledWith('catalog');
  });

  it('shows a new value from outside, for example after the filters are cleared', () => {
    const { rerender } = renderIn('en', <SearchBox value="old" onChange={vi.fn()} />);

    rerender(<SearchBox value="" onChange={vi.fn()} />);

    expect(screen.getByRole<HTMLInputElement>('searchbox').value).toBe('');
  });

  // Try-out 2026-11-08: the search matches tags, notes and links too (repo-view.ts searchText),
  // and the placeholder says so, as in Main.dc.html (`searchPh`).
  it.each([
    ['en', ['names', 'descriptions', 'topics', 'tags', 'notes', 'links']],
    ['he', ['בשם', 'בתיאור', 'topics', 'בתגים', 'בהערות', 'ובקישורים']],
  ] as const)('says in %s everything it searches', (locale, words) => {
    renderIn(locale, <SearchBox value="" onChange={vi.fn()} />);
    const placeholder = screen.getByRole('searchbox').getAttribute('placeholder') ?? '';

    words.forEach((word) => {
      expect(placeholder).toContain(word);
    });
    expect(placeholder).toBe((locale === 'en' ? en : he)['search.placeholder']);
  });
});

describe('SortMenu', () => {
  it('chooses the sort key and reverses the order', () => {
    const onChange = vi.fn();
    renderIn('en', <SortMenu sort={{ key: 'starred', direction: 'desc' }} onChange={onChange} />);

    fireEvent.change(screen.getByRole('combobox', { name: en['sort.label'] }), {
      target: { value: 'name' },
    });
    expect(onChange).toHaveBeenLastCalledWith({ key: 'name', direction: 'asc' });

    fireEvent.click(screen.getByRole('button', { name: en['sort.reverse'] }));
    expect(onChange).toHaveBeenLastCalledWith({ key: 'starred', direction: 'asc' });
  });

  it('shows a reversed order as pressed', () => {
    renderIn('he', <SortMenu sort={{ key: 'name', direction: 'desc' }} onChange={vi.fn()} />);

    expect(
      screen.getByRole('button', { name: he['sort.reverse'] }).getAttribute('aria-pressed'),
    ).toBe('true');
  });

  // Review R: the new look draws the sort's icon once, on the button that reverses the order.
  it('draws the sort icon once in the new look, on the reverse button', () => {
    const view = renderIn(
      'he',
      <SortMenu sort={{ key: 'name', direction: 'asc' }} onChange={vi.fn()} variant="new" />,
    );

    const label = view.container.querySelector('label');
    expect(label?.querySelector('svg')).toBeNull();
    expect(label?.textContent).toContain(he['look.bar.sort']);
    const reverse = screen.getByRole('button', { name: he['sort.reverse'] });
    expect(reverse.querySelectorAll('svg')).toHaveLength(1);
  });
});

describe('ViewModeToggle', () => {
  it('switches between cards and the compact list, with the current one pressed', () => {
    const onChange = vi.fn();
    renderIn('en', <ViewModeToggle mode="cards" onChange={onChange} />);

    const cards = screen.getByRole('button', { name: en['view.cards'] });
    const list = screen.getByRole('button', { name: en['view.compact'] });
    expect(cards.getAttribute('aria-pressed')).toBe('true');
    expect(list.getAttribute('aria-pressed')).toBe('false');

    fireEvent.click(list);
    expect(onChange).toHaveBeenCalledWith('compact');
  });
});

describe('EmptyState', () => {
  it('explains an empty result and offers to clear the filters', () => {
    const onClear = vi.fn();
    renderIn('en', <EmptyState kind="no-results" onClear={onClear} />);

    expect(screen.getByText(en['empty.title'])).toBeDefined();
    fireEvent.click(screen.getByRole('button', { name: en['filters.clear'] }));
    expect(onClear).toHaveBeenCalledTimes(1);
  });

  it('says when nothing was synced yet, and when the list is loading', () => {
    const { rerender } = renderIn('he', <EmptyState kind="none" onClear={vi.fn()} />);
    expect(screen.getByText(he['empty.none.title'])).toBeDefined();
    expect(screen.queryByRole('button')).toBeNull();

    rerender(<EmptyState kind="loading" onClear={vi.fn()} />);
    expect(screen.getByRole('status').textContent).toBe(he['empty.loading']);
  });
});
