import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { storedRepo } from '../../../tests/fixtures/corpus';
import { plain, renderIn, stubElementWidth } from '../../../tests/support/ui';
import { createRepoStore } from '@/features/corpus/repo-store';
import type { SyncStatusState } from '@/features/corpus/use-sync-status';
import { LibraryRoute } from '@/features/dashboard-ui/LibraryRoute';
import { buildRepoViews } from '@/features/search/repo-view';
import { getDb } from '@/shared/db/db';
import type { Repo } from '@/shared/db/types';
import { en } from '@/shared/i18n/en';
import { OwnersSection } from './OwnersSection';

// T4.20, FR-20, D48: the "Owners" part of the sidebar groups the repositories by owner on its
// own, with an icon that is not the folders' one: the 8 largest owners and the rest under a
// "more" button, each with its count of active repositories. Choosing one filters the library
// and stays in the hash.
const OWNERS = [
  'alpha',
  'bravo',
  'charlie',
  'delta',
  'echo',
  'foxtrot',
  'golf',
  'hotel',
  'india',
  'juliet',
];

function reposOf(): readonly Repo[] {
  // alpha has 10 repositories, bravo 9, ..., juliet 1; one more alpha repository is gone.
  const active = OWNERS.flatMap((owner, rank) =>
    Array.from({ length: OWNERS.length - rank }, (_, index) =>
      storedRepo(rank * 100 + index + 1, {
        ownerLogin: owner,
        fullName: `${owner}/repo-${String(index)}`,
      }),
    ),
  );
  const gone = storedRepo(999, {
    ownerLogin: 'alpha',
    fullName: 'alpha/gone',
    status: 'gone',
    goneAt: '2026-11-01T00:00:00Z',
  });
  return [...active, gone];
}

describe('OwnersSection', () => {
  it('shows the 8 largest owners with their counts, and the rest on request', () => {
    const onSelect = vi.fn();
    renderIn(
      'en',
      <OwnersSection views={buildRepoViews(reposOf())} current="BRAVO" onSelect={onSelect} />,
    );
    const section = screen.getByRole('region', { name: /Owners/u });
    const buttons = () =>
      within(section)
        .getAllByRole('button')
        .filter((button) => button.hasAttribute('aria-pressed'));

    expect(buttons().map((button) => plain(button.textContent))).toEqual([
      'alpha10',
      'bravo9',
      'charlie8',
      'delta7',
      'echo6',
      'foxtrot5',
      'golf4',
      'hotel3',
    ]);
    expect(buttons()[1]?.getAttribute('aria-pressed')).toBe('true');
    expect(buttons()[1]?.getAttribute('data-state')).toBe('active');

    const more = within(section).getByRole('button', { name: '2 more owners' });
    expect(more.getAttribute('aria-expanded')).toBe('false');
    fireEvent.click(more);
    expect(buttons()).toHaveLength(10);
    expect(within(section).getByRole('button', { name: en['owners.less'] })).toBeDefined();

    fireEvent.click(within(section).getByRole('button', { name: /juliet/u }));
    expect(onSelect).toHaveBeenCalledWith('juliet');
  });

  // Phase 4 review L4: an owner chosen from 'more' opens the list, and 'Show fewer' still closes it.
  it('closes the list on Show fewer while the owner chosen from it is current', () => {
    renderIn(
      'en',
      <OwnersSection views={buildRepoViews(reposOf())} current="juliet" onSelect={vi.fn()} />,
    );
    const section = screen.getByRole('region', { name: /Owners/u });
    const less = within(section).getByRole('button', { name: en['owners.less'] });
    expect(within(section).getByRole('button', { name: /juliet/u })).toBeDefined();

    fireEvent.click(less);

    const more = within(section).getByRole('button', { name: '2 more owners' });
    expect(more.getAttribute('aria-expanded')).toBe('false');
    expect(within(section).queryByRole('button', { name: /juliet/u })).toBeNull();
  });

  it('has its own icon, unlike the folders', () => {
    renderIn(
      'en',
      <OwnersSection views={buildRepoViews(reposOf())} current={null} onSelect={vi.fn()} />,
    );
    const heading = screen.getByRole('heading', { name: /Owners/u });

    expect(heading.querySelector('svg path')?.getAttribute('d')).not.toBe(
      'M3.5 5.5h6l2 2h9v12h-17z',
    );
  });

  it('draws the mark it is given for each owner, in place of the building (D64)', () => {
    renderIn(
      'en',
      <OwnersSection
        views={buildRepoViews(reposOf())}
        current={null}
        onSelect={vi.fn()}
        renderMark={(login) => <b data-mark={login} />}
      />,
    );
    const row = screen.getByRole('button', { name: /^alpha/u });

    expect(row.querySelector('b')?.getAttribute('data-mark')).toBe('alpha');
    expect(row.querySelector('svg')).toBeNull();
  });
});

describe('choosing an owner in the library', () => {
  const idleSync: SyncStatusState = {
    progress: null,
    status: null,
    error: null,
    authFailed: false,
    start: vi.fn(),
    cancel: vi.fn(),
  };

  beforeEach(async () => {
    stubElementWidth(1000);
    vi.stubGlobal('scrollTo', vi.fn());
    await getDb().repos.clear();
    await createRepoStore(getDb()).putMany([
      storedRepo(1, { ownerLogin: 'example-org', fullName: 'example-org/atlas' }),
      storedRepo(2, { ownerLogin: 'example-org', fullName: 'example-org/beacon' }),
      storedRepo(3, { ownerLogin: 'example-user', fullName: 'example-user/compass' }),
    ]);
  });

  it('filters the list, names the owner in the head and keeps it in the hash', async () => {
    window.history.replaceState(null, '', '#/');
    renderIn(
      'en',
      <LibraryRoute
        listMode="cards"
        onListModeChange={vi.fn()}
        sync={idleSync}
        now={Date.parse('2026-11-03T10:00:00Z')}
        onNavigate={vi.fn()}
      />,
    );
    const owners = await screen.findByRole('region', { name: /Owners/u });
    fireEvent.click(within(owners).getByRole('button', { name: /example-org/u }));

    expect(window.location.hash).toBe('#/?owner=example-org');
    expect(await screen.findByRole('heading', { level: 1, name: 'example-org' })).toBeDefined();
    const grid = screen.getByRole('list', { name: en['grid.label'] });
    await waitFor(() => {
      expect(
        within(grid)
          .getAllByRole('heading')
          .map((h) => plain(h.textContent)),
      ).toEqual(['example-org/atlas', 'example-org/beacon']);
    });
    expect(
      screen.getByRole('link', { name: /example-org.? on GitHub/u }).getAttribute('href'),
    ).toBe('https://github.com/example-org');
  });
});
