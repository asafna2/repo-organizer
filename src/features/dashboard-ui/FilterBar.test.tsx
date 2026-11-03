import { act, fireEvent, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { storedRepo } from '../../../tests/fixtures/corpus';
import { plain, renderIn } from '../../../tests/support/ui';
import { languageFacets } from '@/features/search/filters';
import { DEFAULT_QUERY, isDefaultQuery } from '@/features/search/query-state';
import { buildRepoViews } from '@/features/search/repo-view';
import { en } from '@/shared/i18n/en';
import { he } from '@/shared/i18n/he';
import { FilterBar } from './FilterBar';
import { useHashState } from './use-hash-state';

const views = buildRepoViews([
  storedRepo(1, { language: 'Go' }),
  storedRepo(2, { language: 'Go' }),
  storedRepo(3, { language: 'Rust' }),
]);

function Harness({ listsKnown = false }: { readonly listsKnown?: boolean }) {
  const { query, setQuery } = useHashState();
  return (
    <FilterBar
      listsKnown={listsKnown}
      filters={query.filters}
      languages={languageFacets(views)}
      canClear={!isDefaultQuery(query)}
      onChange={(filters) => {
        setQuery({ ...query, filters });
      }}
      onClear={() => {
        setQuery(DEFAULT_QUERY);
      }}
    />
  );
}

afterEach(() => {
  window.history.replaceState(null, '', '#');
});

describe('FilterBar', () => {
  it('writes a changed filter into the URL hash', () => {
    renderIn('en', <Harness />);

    fireEvent.change(screen.getByRole('combobox', { name: en['filters.fork'] }), {
      target: { value: 'only' },
    });
    expect(window.location.hash).toBe('#/?fork=only');

    fireEvent.change(screen.getByRole('combobox', { name: en['filters.language'] }), {
      target: { value: 'Go' },
    });
    expect(window.location.hash).toBe('#/?lang=Go&fork=only');
  });

  it('offers each language with its count, most used first', () => {
    renderIn('en', <Harness />);

    const options = screen
      .getAllByRole('option')
      .filter((option) => option.closest('select')?.name === 'language');
    expect(options.map((option) => plain(option.textContent))).toEqual([
      en['filters.language.any'],
      'Go (2)',
      'Rust (1)',
    ]);
  });

  it('shows the filters of a hash it is opened with, and of a hash the back button restores', () => {
    window.history.replaceState(null, '', '#/?archived=exclude&gone=only');
    renderIn('he', <Harness />);

    expect(
      screen.getByRole<HTMLSelectElement>('combobox', { name: he['filters.archived'] }).value,
    ).toBe('exclude');
    expect(
      screen.getByRole<HTMLSelectElement>('combobox', { name: he['filters.gone'] }).value,
    ).toBe('only');

    act(() => {
      window.history.replaceState(null, '', '#/?private=only');
      window.dispatchEvent(new HashChangeEvent('hashchange'));
    });

    expect(
      screen.getByRole<HTMLSelectElement>('combobox', { name: he['filters.private'] }).value,
    ).toBe('only');
    expect(
      screen.getByRole<HTMLSelectElement>('combobox', { name: he['filters.gone'] }).value,
    ).toBe('exclude');
  });

  // Review L10: a language from the hash that no repo has is shown, not "All languages".
  it('shows a language from the hash that no repository has, with its zero count', () => {
    window.history.replaceState(null, '', '#/?lang=Cobol');
    renderIn('en', <Harness />);

    const select = screen.getByRole<HTMLSelectElement>('combobox', {
      name: en['filters.language'],
    });
    expect(select.value).toBe('Cobol');
    expect(plain(select.selectedOptions[0]?.textContent)).toBe('Cobol (0)');
  });

  // T5.07, FR-09: the follow-up filter, overdue among its choices, lives in the hash.
  it('filters by follow-up date, overdue among the choices', () => {
    renderIn('en', <Harness />);

    const select = screen.getByRole<HTMLSelectElement>('combobox', { name: en['filters.due'] });
    expect(Array.from(select.options).map((option) => option.textContent)).toEqual([
      en['filters.due.any'],
      en['filters.due.scheduled'],
      en['filters.due.overdue'],
      en['filters.due.today'],
      en['filters.due.week'],
      en['filters.due.later'],
      en['filters.due.none'],
    ]);
    fireEvent.change(select, { target: { value: 'overdue' } });

    expect(window.location.hash).toBe('#/?due=overdue');
  });

  it('clears every filter, and offers to clear only when something is set', () => {
    window.history.replaceState(null, '', '#/?fork=exclude');
    renderIn('en', <Harness />);

    fireEvent.click(screen.getByRole('button', { name: en['filters.clear'] }));

    expect(window.location.hash).toBe('#/');
    expect(screen.queryByRole('button', { name: en['filters.clear'] })).toBeNull();
  });
});

// Phase 4 review M6: the 'not in any GitHub list' filter has a control once a Lists snapshot
// exists, and also while the hash has it on (so a shared link never hides repositories unseen).
describe('FilterBar: not in any GitHub list', () => {
  it('offers the filter only once a Lists snapshot exists, and writes it into the hash', () => {
    const { unmount } = renderIn('en', <Harness />);
    expect(screen.queryByRole('checkbox', { name: en['filters.notInList'] })).toBeNull();
    unmount();

    renderIn('en', <Harness listsKnown />);
    fireEvent.click(screen.getByRole('checkbox', { name: en['filters.notInList'] }));

    expect(window.location.hash).toBe('#/?nolist=1');
  });

  it('shows the filter while the hash has it on, so it can be turned off', () => {
    window.history.replaceState(null, '', '#/?nolist=1');
    renderIn('en', <Harness />);
    const box = screen.getByRole('checkbox', { name: en['filters.notInList'] });

    expect(box).toHaveProperty('checked', true);
    fireEvent.click(box);
    expect(window.location.hash).toBe('#/');
  });
});
