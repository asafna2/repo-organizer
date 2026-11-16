import { act, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { plain, renderIn } from '../../../tests/support/ui';
import { en } from '@/shared/i18n/en';
import { SAVED_WAIT_MS, SidePane, type SidePaneProps } from './SidePane';

// Try-out 2026-11-12 (D58), code review L11: a route with the "just saved" mark waits for its
// repository a while, saying so, then calls it missing as any route does.

const FRESH = 'example-org/fresh';

function renderPane(props: Partial<SidePaneProps> = {}) {
  const all: SidePaneProps = {
    open: null,
    notice: null,
    focus: true,
    missing: FRESH,
    waitKey: `${FRESH}?1`,
    now: Date.parse('2026-11-12T10:00:00Z'),
    onClose: vi.fn(),
    onOpen: vi.fn(),
    ...props,
  };
  return renderIn('en', <SidePane {...all} />);
}

const missingHeading = () =>
  screen.queryByRole('heading', {
    name: (name) => plain(name) === en['repoRoute.missing'].replace('{name}', FRESH),
  });

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

describe('SidePane and a repository saved a moment ago', () => {
  it('waits for it, saying so, then calls it missing after the wait', () => {
    renderPane();

    expect(plain(screen.getByRole('status').textContent)).toBe(
      en['repoRoute.loading'].replace('{name}', FRESH),
    );
    expect(missingHeading()).toBeNull();

    act(() => {
      vi.advanceTimersByTime(SAVED_WAIT_MS);
    });

    expect(missingHeading()).not.toBeNull();
    expect(screen.getByRole('button', { name: en['repoRoute.save'] })).toBeDefined();
  });

  it('calls a repository missing at once on a route without the mark', () => {
    renderPane({ waitKey: null });

    expect(missingHeading()).not.toBeNull();
  });
});
