import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { sampleRepo } from '../../../tests/fixtures/repos';
import { plain, renderIn } from '../../../tests/support/ui';
import { RepoCard } from '@/features/dashboard-ui/RepoCard';
import { RepoRow } from '@/features/dashboard-ui/RepoRow';
import { indexUserData, toRepoView, type RepoView } from '@/features/search/repo-view';
import type { Link } from '@/shared/db/types';
import { LinkCountChip } from './LinkCountChip';

// T3.19, FR-17: the number of live links of a repository, on its card and its row, and only when
// it has some. The tags and the note show on the card too (T3.09).

const NOW = Date.parse('2026-11-03T12:00:00Z');
const META = { updatedAt: '2026-11-03T10:00:00.000Z', deletedAt: null, deviceId: 'device-test' };

function link(id: string, deleted = false): Link {
  return {
    id,
    repoId: 7,
    folderId: null,
    url: `https://example.com/${id}`,
    title: id,
    position: 1,
    createdAt: META.updatedAt,
    ...META,
    deletedAt: deleted ? META.updatedAt : null,
  };
}

function viewWith(links: readonly Link[]): RepoView {
  const tag = { id: 'tag-1', name: 'research', normalized: 'research', color: null, ...META };
  const data = indexUserData({
    links,
    tags: [tag],
    repoTags: [{ repoId: 7, tagId: 'tag-1', origin: 'manual', ...META }],
    notes: [{ repoId: 7, body: 'Check the license', ...META }],
  });
  return toRepoView(sampleRepo({ id: 7, fullName: 'example-org/catalog-tool' }), data);
}

describe('LinkCountChip', () => {
  it('counts the links, and shows nothing without any', () => {
    renderIn('en', <LinkCountChip count={2} />);
    expect(plain(screen.getByText('2 links').textContent)).toBe('2 links');

    renderIn('he', <LinkCountChip count={2} />);
    expect(screen.getByText('שני קישורים')).toBeDefined();
  });

  it('renders nothing for zero links', () => {
    const view = renderIn('en', <LinkCountChip count={0} />);
    expect(view.container.textContent).toBe('');
  });
});

describe('the card and the row with user data', () => {
  it('show the live links of the repository, the tags and the note on the card', () => {
    const repo = viewWith([link('a'), link('b'), link('c', true)]);
    renderIn('en', <RepoCard repo={repo} now={NOW} />);

    const card = screen.getByRole('article');
    expect(within(card).getByText('2 links')).toBeDefined();
    expect(within(card).getByText('research')).toBeDefined();
    expect(within(card).getByText('Check the license')).toBeDefined();
  });

  it('show the link count on the row', () => {
    renderIn('en', <RepoRow repo={viewWith([link('a')])} now={NOW} />);

    expect(screen.getByText('1 link')).toBeDefined();
  });

  it('show no chip without live links', () => {
    renderIn('en', <RepoCard repo={viewWith([link('gone', true)])} now={NOW} />);
    renderIn('en', <RepoRow repo={viewWith([])} now={NOW} />);

    expect(screen.queryByText(/link/u)).toBeNull();
  });
});
