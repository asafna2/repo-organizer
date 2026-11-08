// Round 3, the user's item 17: "Forks behind their upstream" in the filter bar, offered once a
// fork status is known (and while the hash has it on), with "Check all forks now" beside it.
import { fireEvent, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import { playBackground } from '../../../tests/support/background';
import { renderIn } from '../../../tests/support/ui';
import { DEFAULT_QUERY, isDefaultQuery } from '@/features/search/query-state';
import { FilterBar } from './FilterBar';
import { useHashState } from './use-hash-state';

function Harness({ forksKnown }: { readonly forksKnown: boolean }) {
  const { query, setQuery } = useHashState();
  return (
    <FilterBar
      forksKnown={forksKnown}
      filters={query.filters}
      languages={[]}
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

const BEHIND = { name: 'Forks behind their upstream' };

beforeEach(() => {
  fakeBrowser.reset();
});

afterEach(() => {
  window.history.replaceState(null, '', '#');
});

describe('the fork filter', () => {
  it('is offered once a fork status is known, and puts behind=1 in the hash', () => {
    const { unmount } = renderIn('en', <Harness forksKnown={false} />);
    expect(screen.queryByRole('checkbox', BEHIND)).toBeNull();
    unmount();

    renderIn('en', <Harness forksKnown />);
    fireEvent.click(screen.getByRole('checkbox', BEHIND));

    expect(window.location.hash).toBe('#/?behind=1');
    expect(screen.getByRole<HTMLInputElement>('checkbox', BEHIND).checked).toBe(true);
  });

  it('stays while the hash has it on, so a shared link can turn it off', () => {
    window.history.replaceState(null, '', '#/?behind=1');
    renderIn('en', <Harness forksKnown={false} />);

    expect(screen.getByRole<HTMLInputElement>('checkbox', BEHIND).checked).toBe(true);
  });

  it('checks every own fork now from the button beside it', async () => {
    const seen = playBackground((message) =>
      message.type === 'forks/refresh'
        ? { checked: 3, failed: 0, stopped: false }
        : 'errors.messaging.unsupported',
    );
    renderIn('en', <Harness forksKnown />);

    fireEvent.click(screen.getByRole('button', { name: 'Check all forks now' }));

    await screen.findByRole('button', { name: 'Check all forks now' });
    expect(seen).toHaveBeenCalledWith({ type: 'forks/refresh', payload: {} });
  });
});
