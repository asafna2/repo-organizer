import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { sampleRepo } from '../../../../tests/fixtures/repos';
import { followUp, meta, tag, tagging } from '../../../../tests/support/sync-data';
import { plain, renderIn } from '../../../../tests/support/ui';
import { buildRepoViews, indexUserData, type RepoView } from '@/features/search/repo-view';
import type { FollowUp } from '@/shared/db/types';
import { he } from '@/shared/i18n/he';
import { PosterCard } from './PosterCard';

const NOW = Date.parse('2026-12-25T10:00:00.000Z');

function viewOf(
  name: string,
  options: { readonly tags?: readonly string[]; readonly due?: FollowUp } = {},
): RepoView {
  const repo = sampleRepo({ id: 7, fullName: `octo-org/${name}`, ownerLogin: 'octo-org' });
  const tags = options.tags ?? [];
  const data = indexUserData({
    tags: tags.map((label, index) => tag(`t${String(index)}`, label)),
    repoTags: tags.map((_, index) => tagging(7, `t${String(index)}`)),
    followUps: options.due === undefined ? [] : [options.due],
  });
  const [view] = buildRepoViews([repo], data);
  if (view === undefined) {
    throw new Error('No view.');
  }
  return view;
}

function dueAt(iso: string): FollowUp {
  return { ...followUp(7, meta(0)), dueAt: iso, nextFireAt: iso };
}

describe('PosterCard', () => {
  it('shows the owner on every card, its letter in the avatar, and the name', () => {
    renderIn('he', <PosterCard repo={viewOf('atlas')} now={NOW} />);

    expect(document.querySelector('.rn-avatar')?.textContent).toBe('O');
    expect(document.querySelector('.rn-card-owner bdi')?.textContent).toBe('octo-org');
    expect(document.querySelector('.rn-card-name')?.textContent).toBe('atlas');
    expect(document.querySelector('.rn-card-name')?.className).toBe('rn-card-name');
  });

  it('sizes a long name down, as the design fits it', () => {
    renderIn('he', <PosterCard repo={viewOf('a-very-long-repository')} now={NOW} />);

    expect(document.querySelector('.rn-card-name')?.className).toContain('rn-card-name-long');
  });

  it('shows three tags, or two and the number of the others', () => {
    const { unmount } = renderIn(
      'he',
      <PosterCard repo={viewOf('atlas', { tags: ['go', 'maps', 'tiles'] })} now={NOW} />,
    );
    expect(screen.getByRole('list', { name: he['details.tags'] }).children).toHaveLength(3);
    unmount();

    renderIn(
      'he',
      <PosterCard repo={viewOf('atlas', { tags: ['go', 'maps', 'tiles', 'web'] })} now={NOW} />,
    );
    const items = screen.getByRole('list', { name: he['details.tags'] }).children;
    expect(items).toHaveLength(3);
    expect(items[2]?.querySelector('[dir="ltr"]')?.textContent).toBe('+2');
  });

  it('marks a repository with no tags as unsorted', () => {
    renderIn('he', <PosterCard repo={viewOf('atlas')} now={NOW} />);

    expect(document.querySelector('.rn-tag-none')?.textContent).toBe(he['nav.unsorted']);
  });

  it("says a follow-up in today's chip words, and only a late one takes the vermilion", () => {
    const { unmount } = renderIn(
      'he',
      <PosterCard repo={viewOf('atlas', { due: dueAt('2026-12-25T12:00:00.000Z') })} now={NOW} />,
    );
    const today = document.querySelector('.rn-card-meta .rn-meta-end > span');
    expect(plain(today?.textContent)).toMatch(/^מעקב: היום, /);
    expect(today?.className).toBe('rn-meta-item');
    // Round 25: the word is its own part, which a narrow card keeps only for assistive tech.
    expect(today?.querySelector('.rn-meta-word')?.textContent).toBe(he['look.card.followUp']);
    unmount();

    renderIn(
      'he',
      <PosterCard repo={viewOf('atlas', { due: dueAt('2026-12-23T12:00:00.000Z') })} now={NOW} />,
    );
    expect(document.querySelector('.rn-card-meta .rn-meta-end > span')?.className).toBe(
      'rn-meta-item rn-meta-due',
    );
  });

  it('says the stars with their number, and rings the open and the selected card', () => {
    renderIn('he', <PosterCard repo={viewOf('atlas')} now={NOW} current selected />);

    expect(plain(screen.getByText(/כוכבים ב-GitHub/).textContent)).toBe('כוכבים ב-GitHub: 42');
    expect(document.querySelector('article')?.className).toBe(
      'rn-card rn-card-current rn-card-selected',
    );
  });

  it('keeps the highlight attributes of the original look off the card (N7)', () => {
    renderIn('he', <PosterCard repo={viewOf('atlas', { tags: ['go'] })} now={NOW} current />);

    expect(
      document.querySelector('[data-hl], [data-selected], [data-state], [data-due]'),
    ).toBeNull();
  });
});
