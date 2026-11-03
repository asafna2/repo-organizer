import { act, fireEvent, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { storedRepo } from '../../../tests/fixtures/corpus';
import { renderIn, stubElementWidth } from '../../../tests/support/ui';
import { buildRepoViews } from '@/features/search/repo-view';
import { en } from '@/shared/i18n/en';
import { LibraryPane } from './LibraryPane';
import { SEARCH_DELAY_MS } from './SearchBox';
import { useHashState } from './use-hash-state';

const NOW = Date.parse('2026-11-03T12:00:00Z');
const views = buildRepoViews([storedRepo(1), storedRepo(2), storedRepo(3)]);

/** The library column wired to the URL hash, as DashboardScreen wires it. */
function Pane() {
  const { query, setQuery } = useHashState();
  return (
    <LibraryPane
      {...{ views, query, setQuery }}
      shown={views}
      facets={[]}
      listMode="cards"
      onListModeChange={vi.fn()}
      openId={null}
      onOpen={vi.fn()}
      now={NOW}
      banner={null}
    />
  );
}

function searchBox(): HTMLInputElement {
  return screen.getByRole<HTMLInputElement>('searchbox', { name: en['search.label'] });
}

beforeEach(() => {
  stubElementWidth(1000);
  vi.stubGlobal('scrollTo', vi.fn());
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
  window.history.replaceState(null, '', '#');
});

// Review M1: the search reports its text after a pause; a control used in that pause must stay.
describe('LibraryPane search while other controls change', () => {
  it('keeps a sort chosen before the typed text is reported', () => {
    renderIn('en', <Pane />);

    fireEvent.change(searchBox(), { target: { value: 'react' } });
    fireEvent.change(screen.getByRole('combobox', { name: en['sort.label'] }), {
      target: { value: 'name' },
    });
    act(() => {
      vi.advanceTimersByTime(SEARCH_DELAY_MS + 50);
    });

    expect(window.location.hash).toBe('#/?q=react&sort=name');
  });

  it('drops the typed text when the filters and the search are cleared before it is reported', () => {
    window.history.replaceState(null, '', '#/?fork=exclude');
    renderIn('en', <Pane />);

    fireEvent.change(searchBox(), { target: { value: 'react' } });
    fireEvent.click(screen.getByRole('button', { name: en['filters.clear'] }));
    act(() => {
      vi.advanceTimersByTime(SEARCH_DELAY_MS + 50);
    });

    expect(window.location.hash).toBe('#/');
    expect(searchBox().value).toBe('');
  });
});
