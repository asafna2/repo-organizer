import { fireEvent, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { sampleRepo } from '../../../tests/fixtures/repos';
import { renderIn } from '../../../tests/support/ui';
import { LibraryNav } from '@/features/dashboard-ui/LibraryNav';
import {
  LIBRARY_SCOPES,
  scopeCounts,
  scopeOf,
  withScope,
} from '@/features/dashboard-ui/library-scopes';
import { RepoCard } from '@/features/dashboard-ui/RepoCard';
import { RepoRow } from '@/features/dashboard-ui/RepoRow';
import { DEFAULT_FILTERS } from '@/features/search/filters';
import { indexUserData, toRepoView, type RepoView } from '@/features/search/repo-view';
import { en } from '@/shared/i18n/en';
import { he } from '@/shared/i18n/he';
import { SavedBadge } from './SavedBadge';

// T3.25, FR-19: a repository saved in the extension carries a bookmark on its card and its row;
// the library has a "saved in the extension" view with its count, next to starred and mine.

const NOW = Date.parse('2026-11-03T12:00:00Z');
const META = { updatedAt: '2026-11-03T10:00:00.000Z', deletedAt: null, deviceId: 'device-test' };

function savedView(id: number, status: 'active' | 'gone' = 'active'): RepoView {
  const repo = sampleRepo({
    id,
    fullName: `example-org/saved-${String(id)}`,
    sources: { starred: false, owned: false },
    starredAt: null,
    status,
  });
  const savedRepos = [
    {
      repoId: id,
      nodeId: null,
      fullName: repo.fullName,
      savedAt: META.updatedAt,
      importBatchId: null,
      ...META,
    },
  ];
  return toRepoView(repo, indexUserData({ savedRepos }));
}

const starred = toRepoView(sampleRepo({ id: 3 }));

describe('SavedBadge', () => {
  it('is a bookmark named for assistive technology', () => {
    renderIn('en', <SavedBadge />);
    expect(screen.getByRole('img', { name: en['card.saved'] })).toBeDefined();
  });

  it('marks a saved repository on its card and its row, and no other', () => {
    renderIn('en', <RepoCard repo={savedView(7)} now={NOW} />);
    renderIn('he', <RepoRow repo={savedView(8)} now={NOW} />);
    renderIn('en', <RepoCard repo={starred} now={NOW} />);

    const [savedCard, starredCard] = screen.getAllByRole('article');
    expect(
      within(savedCard ?? document.body).getByRole('img', { name: en['card.saved'] }),
    ).toBeDefined();
    expect(
      within(starredCard ?? document.body).queryByRole('img', { name: en['card.saved'] }),
    ).toBeNull();
    expect(screen.getByRole('img', { name: he['card.saved'] })).toBeDefined();
  });
});

describe('the saved library view', () => {
  const savedFilters = { ...DEFAULT_FILTERS, sources: ['saved' as const] };

  it('comes after starred and is a source preset of the filters', () => {
    expect(LIBRARY_SCOPES).toEqual(['all', 'starred', 'saved', 'mine', 'forks', 'private']);
    const scope = scopeOf(savedFilters);
    expect(scope).toBe('saved');
    expect(scope === null ? null : withScope(DEFAULT_FILTERS, scope)).toEqual(savedFilters);
  });

  it('counts the saved repositories that are not gone', () => {
    const counts = scopeCounts([savedView(7), savedView(8), savedView(9, 'gone'), starred]);

    expect(counts).toMatchObject({ saved: 2, all: 3, starred: 1 });
  });

  it('is offered in the sidebar with its count', () => {
    const onSelect = vi.fn();
    const counts = { all: 5, starred: 3, saved: 2, mine: 0, forks: 0, private: 0 };
    renderIn(
      'en',
      <LibraryNav current={scopeOf(savedFilters)} counts={counts} onSelect={onSelect} />,
    );

    const button = screen.getByRole('button', { name: /^Saved in extension/u });
    expect(button.getAttribute('aria-pressed')).toBe('true');
    expect(within(button).getByText('2')).toBeDefined();
    fireEvent.click(screen.getByRole('button', { name: /^Starred/u }));
    expect(onSelect).toHaveBeenCalledWith('starred');
  });
});
