import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { folderFixture, folderItemFixture } from '../../../tests/fixtures/folders';
import { followUpFixture } from '../../../tests/fixtures/follow-ups';
import { sampleRepo } from '../../../tests/fixtures/repos';
import { statusOf } from '../../../tests/support/forks';
import { tagging } from '../../../tests/support/sync-data';
import { plain, renderIn } from '../../../tests/support/ui';
import { FolderInfoProvider, folderInfoOf } from '@/features/folders/folder-context';
import { buildRepoViews, indexUserData, toRepoView } from '@/features/search/repo-view';
import { createTranslator } from '@/shared/i18n/translate';
import type { Tag } from '@/shared/db/types';
import { en } from '@/shared/i18n/en';
import { he } from '@/shared/i18n/he';
import { RepoCard } from './RepoCard';
import { RepoRow } from './RepoRow';

const NOW = Date.parse('2026-11-03T12:00:00Z');

const starredRepo = sampleRepo({
  id: 7,
  fullName: 'example-org/catalog-tool',
  ownerLogin: 'example-org',
  description: 'כלי קטלוג for stars',
  language: 'TypeScript',
  stargazersCount: 3593,
  starredAt: '2026-10-30T12:00:00Z',
  isFork: true,
  isArchived: true,
});

const starred = toRepoView(starredRepo);

function sampleTags(names: readonly string[]): readonly Tag[] {
  return names.map((name, index) => ({
    id: `tag-${String(index)}`,
    name,
    normalized: name,
    color: null,
    updatedAt: '2026-11-03T10:00:00.000Z',
    deletedAt: null,
    deviceId: 'device-test',
  }));
}

const SEVEN_TAGS = sampleTags(['alpha', 'beta', 'gamma', 'delta', 'epsilon', 'zeta', 'eta']);

const owned = toRepoView(
  sampleRepo({
    id: 8,
    fullName: 'example-user/dotfiles',
    description: null,
    language: null,
    stargazersCount: 1,
    starredAt: null,
    pushedAt: '2026-11-03T09:00:00Z',
    isPrivate: true,
    sources: { starred: false, owned: true },
  }),
);

/**
 * D63: example-org/tool (id 9) with the tags alpha, beta, gamma and delta, and the user's own
 * fork of it, example-user/tool (id 10), with alpha.
 */
function forkAndOriginal(forkTags = true) {
  const upstream = sampleRepo({ id: 9, nodeId: 'R_9', fullName: 'example-org/tool' });
  const fork = sampleRepo({
    id: 10,
    nodeId: 'R_10',
    fullName: 'example-user/tool',
    ownerLogin: 'example-user',
    isFork: true,
    starredAt: null,
    sources: { starred: false, owned: true },
  });
  const data = indexUserData({
    tags: SEVEN_TAGS.slice(0, 4),
    repoTags: [
      tagging(10, 'tag-0'),
      ...['tag-0', 'tag-1', 'tag-2', 'tag-3'].map((id) => tagging(9, id)),
    ],
    forkStatus: [
      statusOf(10, {
        fullName: 'example-user/tool',
        parentFullName: 'example-org/tool',
        parentKey: 'example-org/tool',
        state: 'behind',
        behindBy: 2,
      }),
    ],
  });
  const [original, own] = buildRepoViews([upstream, fork], data, { forkTags });
  if (original === undefined || own === undefined) {
    throw new Error('No views.');
  }
  return { original, own };
}

describe('RepoCard', () => {
  it('shows the name left to right in a bdi, and the description in its own direction', () => {
    renderIn('he', <RepoCard repo={starred} current={false} now={NOW} />);

    const heading = screen.getByRole('heading');
    expect(heading.textContent).toBe('example-org/catalog-tool');
    expect(heading.querySelector('bdi')?.getAttribute('dir')).toBe('ltr');
    expect(screen.getByText('כלי קטלוג for stars').getAttribute('dir')).toBe('auto');
  });

  it('marks the source, the flags and the stars in English', () => {
    renderIn('en', <RepoCard repo={starred} current={false} now={NOW} />);

    const card = screen.getByRole('article');
    expect(within(card).getByRole('img', { name: en['card.starred'] })).toBeDefined();
    expect(within(card).getByText(en['card.fork'])).toBeDefined();
    expect(within(card).getByText(en['card.archived'])).toBeDefined();
    expect(within(card).queryByText(en['card.private'])).toBeNull();
    expect(within(card).getByText('3,593 stars')).toBeDefined();
    expect(plain(within(card).getByText(/^Starred /).textContent)).toBe('Starred 4 days ago');
    expect(within(card).getByText('TypeScript')).toBeDefined();
  });

  it('uses Hebrew for the same card', () => {
    renderIn('he', <RepoCard repo={starred} current={false} now={NOW} />);

    const card = screen.getByRole('article');
    expect(within(card).getByRole('img', { name: he['card.starred'] })).toBeDefined();
    expect(within(card).getByText(he['card.archived'])).toBeDefined();
    expect(plain(within(card).getByText(/^סומן /).textContent)).toBe('סומן לפני 4 ימים');
  });

  it('shows an owned repo without stars date: owner icon, private flag, last update', () => {
    renderIn('en', <RepoCard repo={owned} current={false} now={NOW} />);

    const card = screen.getByRole('article');
    expect(within(card).getByRole('img', { name: en['card.owned'] })).toBeDefined();
    expect(within(card).queryByRole('img', { name: en['card.starred'] })).toBeNull();
    expect(within(card).getByText(en['card.private'])).toBeDefined();
    expect(within(card).getByText(en['card.noDescription'])).toBeDefined();
    expect(plain(within(card).getByText(/^Updated /).textContent)).toBe('Updated 3 hours ago');
  });

  // Review L9: many tags stay on one row of the fixed-height card, so the note still shows.
  it('shows the first tags and the number of the others, and keeps the note', () => {
    const tags = SEVEN_TAGS;
    const tagged = { ...starred, tags, tagIds: tags.map((tag) => tag.id), note: 'Check it' };
    renderIn('en', <RepoCard repo={tagged} now={NOW} />);

    const list = screen.getByRole('list', { name: en['details.tags'] });
    expect(within(list).getAllByRole('listitem')).toHaveLength(4);
    expect(list.className).toContain('flex-nowrap');
    expect(plain(within(list).getByText('+4').textContent)).toBe('+4');
    expect(screen.getByText('4 more tags')).toBeDefined();
    expect(screen.getByText('Check it')).toBeDefined();
  });

  // D63: an own fork's card shows its own tags first, then its original's with a dashed border
  // and where they come from; three in all, and the number of the others counts both kinds.
  it('shows the own tags, then the original ones dashed, three in all (D63)', () => {
    renderIn('en', <RepoCard repo={forkAndOriginal().own} now={NOW} />);

    const list = screen.getByRole('list', { name: en['details.tags'] });
    const items = within(list).getAllByRole('listitem');
    expect(items.map((item) => plain(item.textContent))).toEqual([
      'alpha',
      `${en['tags.fromOriginal.prefix']} beta`,
      `${en['tags.fromOriginal.prefix']} delta`,
      '+11 more tag',
    ]);
    const stickers = items.slice(0, 3).map((item) => item.querySelector('[data-tone]'));
    expect(stickers.map((sticker) => sticker?.className.includes('border-dashed'))).toEqual([
      false,
      true,
      true,
    ]);
    expect(plain(stickers[1]?.getAttribute('title'))).toBe('From the original: example-org/tool');
    expect(screen.getByText(createTranslator('en')('card.moreTags', { count: 1 }))).toBeDefined();
  });

  it('shows a fork its own tags only when the setting is off (D63)', () => {
    renderIn('en', <RepoCard repo={forkAndOriginal(false).own} now={NOW} />);

    const list = screen.getByRole('list', { name: en['details.tags'] });
    expect(
      within(list)
        .getAllByRole('listitem')
        .map((item) => plain(item.textContent)),
    ).toEqual(['alpha']);
  });

  // D63: the flags tell the user's own fork from any fork, and mark a repository they forked.
  it.each([
    ['en', en],
    ['he', he],
  ] as const)(
    'marks the own fork and the repository it was forked from (%s)',
    (locale, catalog) => {
      const { original, own } = forkAndOriginal();
      const { unmount } = renderIn(locale, <RepoCard repo={own} now={NOW} />);
      expect(screen.getByText(catalog['card.ownFork'])).toBeDefined();
      expect(screen.queryByText(catalog['card.fork'])).toBeNull();
      unmount();

      renderIn(locale, <RepoCard repo={original} now={NOW} />);
      expect(screen.getByText(catalog['card.hasFork'])).toBeDefined();
      expect(screen.queryByText(catalog['card.ownFork'])).toBeNull();
    },
  );

  // Try-out round 2 (#14): the note preview takes the direction of its text, not of its first
  // letter, so a Hebrew note that starts with a Latin name reads right to left.
  it('lays out the note preview by its text', () => {
    const note = 'proveskit ב-GitHub הוא ארגון של חלליות קטנות';
    renderIn('en', <RepoCard repo={{ ...starred, note }} now={NOW} />);

    expect(screen.getByText(note).closest('p')?.getAttribute('dir')).toBe('rtl');
    // Code review L4: the label keeps its own direction inside the note's, so its colon stays
    // after "Note" ("Note:"), never before it.
    expect(screen.getByText(en['card.note']).tagName).toBe('BDI');
  });

  // The merge of the Phase 3 UI review fixes into Phase 4: the strip has the folder chip and the
  // body the first three tags with the number of the others, in one fixed-height card.
  it('shows the folder chip with the first tags and the note in the fixed-height card', () => {
    const data = indexUserData({
      folders: [
        folderFixture('research', { name: 'Research', position: 1 }),
        folderFixture('papers', { name: 'Papers', parentId: 'research' }),
        folderFixture('inspiration', { name: 'Inspiration', position: 2 }),
      ],
      folderItems: [folderItemFixture('inspiration', 7), folderItemFixture('papers', 7)],
    });
    const tags = SEVEN_TAGS;
    const filed = {
      ...toRepoView(starredRepo, data),
      ...{ tags, tagIds: tags.map((tag) => tag.id), note: 'Check it' },
    };
    renderIn(
      'en',
      <FolderInfoProvider value={folderInfoOf(data.folderTree)}>
        <RepoCard repo={filed} now={NOW} />
      </FolderInfoProvider>,
    );

    const card = screen.getByRole('article');
    expect(card.className).toContain('h-[292px]');
    const strip = card.firstElementChild;
    expect(plain(strip?.textContent)).toContain('1.1Papers+1');
    const list = within(card).getByRole('list', { name: en['details.tags'] });
    expect(strip?.contains(list)).toBe(false);
    expect(within(list).getAllByRole('listitem')).toHaveLength(4);
    expect(plain(within(list).getByText('+4').textContent)).toBe('+4');
    expect(within(card).getByText('Check it')).toBeDefined();
  });

  it('marks the card open in the details pane as current, without selecting it', () => {
    renderIn('en', <RepoCard repo={starred} current now={NOW} />);

    const card = screen.getByRole('article');
    expect(card.getAttribute('aria-current')).toBe('true');
    expect(card.hasAttribute('data-selected')).toBe(false);
  });

  // T5.07 (Main.dc.html): the follow-up date opens the bottom row of the card.
  it('shows the follow-up date first in the bottom row', () => {
    const due = '2026-10-31T12:00:00.000Z';
    const data = indexUserData({
      followUps: [followUpFixture(7, { dueAt: due, nextFireAt: due })],
    });
    renderIn('en', <RepoCard repo={toRepoView(starredRepo, data)} now={NOW} />);

    const chip = screen.getByRole('article').querySelector('[data-follow-up]');
    expect(chip?.parentElement?.firstElementChild).toBe(chip);
    expect(plain(chip?.querySelector('.sr-only')?.textContent)).toBe('Follow-up: 3 days overdue');
  });
});

describe('RepoRow', () => {
  it('shows one line per repo with the name in a bdi and the description in its own direction', () => {
    renderIn('he', <RepoRow repo={starred} now={NOW} />);

    const name = screen.getByText('catalog-tool');
    expect(name.closest('bdi')?.getAttribute('dir')).toBe('ltr');
    expect(screen.getByText('כלי קטלוג for stars').getAttribute('dir')).toBe('auto');
    expect(screen.getByText(he['card.fork'])).toBeDefined();
  });

  it('marks the own fork in its row too (D63)', () => {
    renderIn('he', <RepoRow repo={forkAndOriginal().own} now={NOW} />);

    expect(screen.getByText(he['card.ownFork'])).toBeDefined();
    expect(screen.queryByText(he['card.fork'])).toBeNull();
  });

  it('shows the language, the stars and the date columns in English', () => {
    renderIn('en', <RepoRow repo={starred} now={NOW} />);

    expect(screen.getByText('TypeScript')).toBeDefined();
    expect(screen.getByText('3,593 stars')).toBeDefined();
    expect(plain(screen.getByText(/^Starred /).textContent)).toBe('Starred 4 days ago');
  });

  it('shows the follow-up date next to the name (T5.07)', () => {
    const due = '2026-10-31T12:00:00.000Z';
    const data = indexUserData({
      followUps: [followUpFixture(7, { dueAt: due, nextFireAt: due })],
    });
    const { container } = renderIn(
      'en',
      <RepoRow repo={toRepoView(starredRepo, data)} now={NOW} />,
    );

    const chip = container.querySelector('[data-follow-up]');
    expect(plain(chip?.querySelector('.sr-only')?.textContent)).toBe('Follow-up: 3 days overdue');
    expect(chip?.closest('bdi')).toBeNull();
  });
});
