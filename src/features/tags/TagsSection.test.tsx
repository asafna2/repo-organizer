import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { storedRepo } from '../../../tests/fixtures/corpus';
import { testStoreDeps } from '../../../tests/support/user-data';
import { plain, renderIn, stubElementWidth } from '../../../tests/support/ui';
import { createRepoStore } from '@/features/corpus/repo-store';
import type { SyncStatusState } from '@/features/corpus/use-sync-status';
import { LibraryRoute } from '@/features/dashboard-ui/LibraryRoute';
import { buildRepoViews, indexUserData } from '@/features/search/repo-view';
import { getDb } from '@/shared/db/db';
import type { RepoTag, Tag } from '@/shared/db/types';
import { en } from '@/shared/i18n/en';
import { he } from '@/shared/i18n/he';
import { createRepoTagStore } from './repo-tag-store';
import { createTagStore } from './tag-store';
import { TagsSection } from './TagsSection';

// Try-out 2026-11-08 (Main.dc.html `secTags`): the sidebar lists the tags in use, each with its
// sticker colour, its name and how many repositories still on GitHub have it, most used first.
// Choosing one shows the library with that tag; the current one is active (the inverted row and
// the highlighted count, D50), and choosing it again or the visible clear ends it. No tag
// management here (FR-03 stays in the settings).

const META = { updatedAt: '2026-11-03T10:00:00.000Z', deletedAt: null, deviceId: 'device-test' };

const TAGS: readonly Tag[] = [
  { id: 't-alpha', name: 'alpha', normalized: 'alpha', color: 'mint', ...META },
  { id: 't-beta', name: 'beta', normalized: 'beta', color: 'rose', ...META },
  { id: 't-gamma', name: 'gamma', normalized: 'gamma', color: null, ...META },
];

const tagging = (repoId: number, tagId: string): RepoTag => ({
  repoId,
  tagId,
  origin: 'manual',
  ...META,
});

// beta on 1 and 2, alpha on 1 and on the gone repository 9, gamma on 3.
const VIEWS = buildRepoViews(
  [
    storedRepo(1),
    storedRepo(2),
    storedRepo(3),
    storedRepo(9, { status: 'gone', goneAt: '2026-11-01T00:00:00Z' }),
  ],
  indexUserData({
    tags: TAGS,
    repoTags: [
      tagging(1, 't-beta'),
      tagging(2, 't-beta'),
      tagging(1, 't-alpha'),
      tagging(9, 't-alpha'),
      tagging(3, 't-gamma'),
    ],
  }),
);

function renderSection(current: readonly string[] = [], locale: 'en' | 'he' = 'en') {
  const onSelect = vi.fn();
  const onClear = vi.fn();
  renderIn(
    locale,
    <TagsSection views={VIEWS} current={current} onSelect={onSelect} onClear={onClear} />,
  );
  return { onSelect, onClear };
}

function tagButtons(): readonly HTMLElement[] {
  return within(screen.getByRole('region', { name: en['tags.sidebar.title'] }))
    .getAllByRole('button')
    .filter((button) => button.hasAttribute('aria-pressed'));
}

describe('TagsSection', () => {
  it('lists the tags in use with their colour and count, most used first', () => {
    renderSection();

    expect(tagButtons().map((button) => plain(button.textContent))).toEqual([
      'beta2',
      'alpha1',
      'gamma1',
    ]);
    const tones = tagButtons().map((button) =>
      button.querySelector('[data-tone]')?.getAttribute('data-tone'),
    );
    expect(tones.slice(0, 2)).toEqual(['rose', 'mint']);
    expect(tones[2]).toBeTruthy();
    tagButtons().forEach((button) => {
      expect(button.getAttribute('aria-pressed')).toBe('false');
    });
  });

  it('marks the current tag as active and offers to choose another', () => {
    const { onSelect, onClear } = renderSection(['t-alpha']);
    const [beta, alpha] = tagButtons();

    expect(alpha?.getAttribute('aria-pressed')).toBe('true');
    expect(alpha?.getAttribute('data-state')).toBe('active');
    expect(alpha?.querySelector('[data-hl="active"]')?.textContent).toBe('1');
    expect(beta?.getAttribute('data-state')).toBeNull();

    fireEvent.click(beta ?? document.body);
    expect(onSelect).toHaveBeenCalledWith('t-beta');
    expect(onClear).not.toHaveBeenCalled();
  });

  it('ends the tag filter when the current tag is chosen again', () => {
    const { onSelect, onClear } = renderSection(['t-beta']);

    fireEvent.click(tagButtons()[0] ?? document.body);

    expect(onClear).toHaveBeenCalledTimes(1);
    expect(onSelect).not.toHaveBeenCalled();
  });

  it('shows a clear while a tag filters, even one that is not in the list', () => {
    const { onClear } = renderSection(['t-removed']);
    const section = screen.getByRole('region', { name: en['tags.sidebar.title'] });

    fireEvent.click(within(section).getByRole('button', { name: en['tags.sidebar.clear'] }));

    expect(onClear).toHaveBeenCalledTimes(1);
  });

  it('shows no clear and no active tag while no tag filters', () => {
    renderSection([]);

    expect(screen.queryByRole('button', { name: en['tags.sidebar.clear'] })).toBeNull();
  });

  it('marks no tag while several filter, and still offers the clear', () => {
    renderSection(['t-alpha', 't-beta']);

    expect(tagButtons().filter((b) => b.getAttribute('aria-pressed') === 'true')).toEqual([]);
    expect(screen.getByRole('button', { name: en['tags.sidebar.clear'] })).toBeDefined();
  });

  it('says when there are no tags yet', () => {
    renderIn(
      'en',
      <TagsSection
        views={buildRepoViews([storedRepo(1)])}
        current={[]}
        onSelect={vi.fn()}
        onClear={vi.fn()}
      />,
    );

    expect(screen.getByText(en['tags.sidebar.empty'])).toBeDefined();
  });

  it('speaks Hebrew', () => {
    renderSection(['t-beta'], 'he');

    const section = screen.getByRole('region', { name: he['tags.sidebar.title'] });
    expect(within(section).getByRole('button', { name: he['tags.sidebar.clear'] })).toBeDefined();
  });
});

describe('choosing a tag in the library', () => {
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
    const db = getDb();
    await Promise.all([db.repos.clear(), db.tags.clear(), db.repoTags.clear()]);
    await createRepoStore(db).putMany([
      storedRepo(1, { fullName: 'example-org/atlas' }),
      storedRepo(2, { fullName: 'example-org/beacon' }),
      storedRepo(3, { fullName: 'example-user/compass' }),
    ]);
    const deps = testStoreDeps(db, 'tag');
    const created = await createTagStore(db, deps).create('research');
    const repoTags = createRepoTagStore(db, deps);
    await repoTags.add(1, created.success ? created.data.id : '');
    await repoTags.add(3, created.success ? created.data.id : '');
  });

  it('filters the list, names the tag in the head, and choosing it again ends it', async () => {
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
    const tags = await screen.findByRole('region', { name: en['tags.sidebar.title'] });
    fireEvent.click(await within(tags).findByRole('button', { name: /research/u }));

    expect(window.location.hash).toBe('#/?tags=tag-1');
    expect(
      await screen.findByRole('heading', { level: 1, name: /Tag: .?research/u }),
    ).toBeDefined();
    const grid = screen.getByRole('list', { name: en['grid.label'] });
    await waitFor(() => {
      expect(
        within(grid)
          .getAllByRole('heading')
          .map((h) => plain(h.textContent)),
      ).toEqual(['example-org/atlas', 'example-user/compass']);
    });

    fireEvent.click(within(tags).getByRole('button', { name: /research/u }));
    expect(window.location.hash).toBe('#/');
  });
});
