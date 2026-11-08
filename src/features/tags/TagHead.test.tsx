import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { storedRepo } from '../../../tests/fixtures/corpus';
import { plain, renderIn } from '../../../tests/support/ui';
import { buildRepoViews, indexUserData } from '@/features/search/repo-view';
import type { Tag } from '@/shared/db/types';
import { en } from '@/shared/i18n/en';
import { he } from '@/shared/i18n/he';
import { findTag, TagHead } from './TagHead';

// Try-out 2026-11-08: the head of the library filtered by one tag names it, from the live
// vocabulary or else from a repository that has it, and says so when no tag has the id.

const META = { updatedAt: '2026-11-03T10:00:00.000Z', deletedAt: null, deviceId: 'device-test' };
const RESEARCH: Tag = { id: 't-r', name: 'research', normalized: 'research', color: null, ...META };
const VIEWS = buildRepoViews(
  [storedRepo(1), storedRepo(2)],
  indexUserData({
    tags: [RESEARCH],
    repoTags: [{ repoId: 2, tagId: 't-r', origin: 'manual', ...META }],
  }),
);

describe('findTag', () => {
  it('takes the tag from the vocabulary first', () => {
    const renamed = { ...RESEARCH, name: 'Research' };

    expect(findTag('t-r', [renamed], VIEWS)?.name).toBe('Research');
  });

  it('falls back to a repository that has the tag', () => {
    expect(findTag('t-r', [], VIEWS)?.name).toBe('research');
  });

  it('finds nothing for an id no tag has, or before the library is read', () => {
    expect(findTag('t-gone', [], VIEWS)).toBeNull();
    expect(findTag('t-r', [], null)).toBeNull();
  });
});

describe('TagHead', () => {
  it('names the tag with the number shown', () => {
    renderIn('en', <TagHead tagId="t-r" views={VIEWS} count={1} />);

    expect(plain(screen.getByRole('heading', { level: 1 }).textContent)).toBe('Tag: research');
    expect(screen.getByText(en['tags.head.sub'])).toBeDefined();
  });

  // Try-out round 1 report: "תג: תג שכבר לא קיים" read awkwardly. A tag that is gone gets a
  // heading of its own, as a folder that is gone does, and a line that says what that means.
  it.each([['he', he] as const, ['en', en] as const])(
    'says in %s that the tag no longer exists, in a heading of its own',
    (locale, catalog) => {
      renderIn(locale, <TagHead tagId="t-gone" views={VIEWS} count={0} />);

      expect(plain(screen.getByRole('heading', { level: 1 }).textContent)).toBe(
        catalog['tags.head.missing'],
      );
      expect(screen.getByText(catalog['tags.head.missingSub'])).toBeDefined();
      expect(screen.queryByText(catalog['tags.head.sub'])).toBeNull();
    },
  );
});
