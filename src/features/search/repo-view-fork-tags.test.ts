// D63 (the user's request of 2026-12-25): an own fork shows its original's own live tags, the
// ones it lacks, after its own. They are computed here, never stored: `tags` and `tagIds` stay the
// fork's own (the picker, the bulk actions and the stores use them), and `shownTagIds` holds both
// for search and the filters. With the setting off, or without a link, a fork shows its own only.
import { describe, expect, it } from 'vitest';
import { ownFork, statusOf } from '../../../tests/support/forks';
import { meta, saved, tag, tagging } from '../../../tests/support/sync-data';
import { sampleRepo } from '../../../tests/fixtures/repos';
import { planBulk } from '@/features/bulk/bulk-plan';
import { NO_OP_KEYS } from '@/features/bulk/plan-text';
import { isUnsorted } from '@/features/folders/unsorted';
import { createTranslator } from '@/shared/i18n/translate';
import { DEFAULT_FILTERS, applyFilters, tagFacets } from './filters';
import { buildRepoViews, indexUserData, toRepoView, type RepoView } from './repo-view';
import { matchesText, tokenize } from './search';

const REACT = tag('tag-react', 'React');
const DRAWING = tag('tag-drawing', 'Drawing');
const TRIALS = tag('tag-trials', 'Trials');
const OLD = tag('tag-old', 'Old', meta(1, 'device-a', true));

const UPSTREAM = sampleRepo({ id: 10, nodeId: 'R_10', fullName: 'example-org/fork-1' });
const OTHER = sampleRepo({ id: 20, nodeId: 'R_20', fullName: 'example-org/other' });

const DATA = indexUserData({
  tags: [REACT, DRAWING, TRIALS, OLD],
  repoTags: [
    tagging(10, REACT.id),
    tagging(10, DRAWING.id),
    tagging(10, OLD.id),
    tagging(1, TRIALS.id),
    tagging(1, REACT.id),
    tagging(20, TRIALS.id),
  ],
  forkStatus: [statusOf(1)],
});

function viewsWith(forkTags?: boolean): readonly RepoView[] {
  const repos = [UPSTREAM, ownFork(1), OTHER];
  return buildRepoViews(repos, DATA, forkTags === undefined ? undefined : { forkTags });
}

function viewOf(views: readonly RepoView[], id: number): RepoView {
  const view = views.find((each) => each.id === id);
  if (view === undefined) {
    throw new Error(`No view ${String(id)}.`);
  }
  return view;
}

describe('the original tags of an own fork (D63)', () => {
  it('adds the live tags of the original the fork lacks, after its own, when on', () => {
    const fork = viewOf(viewsWith(true), 1);

    expect(fork.tags.map((each) => each.name)).toEqual(['React', 'Trials']);
    expect(fork.tagIds).toEqual(['tag-react', 'tag-trials']);
    expect(fork.inheritedTags.map((each) => each.name)).toEqual(['Drawing']);
    expect(fork.shownTagIds).toEqual(['tag-react', 'tag-trials', 'tag-drawing']);
    expect(fork.originalId).toBe(10);
    expect(matchesText(fork, tokenize('drawing'))).toBe(true);
  });

  it('shows the fork its own tags only when off, or when the option is left out', () => {
    for (const views of [viewsWith(false), viewsWith()]) {
      const fork = viewOf(views, 1);

      expect(fork.inheritedTags).toEqual([]);
      expect(fork.shownTagIds).toEqual(fork.tagIds);
      expect(fork.originalId).toBe(10);
      expect(matchesText(fork, tokenize('drawing'))).toBe(false);
    }
  });

  it('gives the original its own forks whatever the setting, and the others nothing', () => {
    for (const views of [viewsWith(true), viewsWith(false)]) {
      const upstream = viewOf(views, 10);
      const other = viewOf(views, 20);

      expect(upstream.ownForks).toEqual([
        { id: 1, fullName: 'example-user/fork-1', forkStatus: statusOf(1) },
      ]);
      expect(upstream.inheritedTags).toEqual([]);
      expect(upstream.originalId).toBeNull();
      expect(upstream.shownTagIds).toEqual(['tag-drawing', 'tag-react']);
      expect(other.ownForks).toEqual([]);
      expect(viewOf(views, 1).ownForks).toEqual([]);
    }
  });

  it('finds the fork by an original tag in the tag filter, any or all, and not untagged', () => {
    const views = viewsWith(true);
    const drawing = { ...DEFAULT_FILTERS, tags: ['tag-drawing'] };
    const both = {
      ...DEFAULT_FILTERS,
      tags: ['tag-drawing', 'tag-trials'],
      tagMode: 'all' as const,
    };

    expect(applyFilters(views, drawing).map((view) => view.id)).toEqual([10, 1]);
    expect(applyFilters(views, both).map((view) => view.id)).toEqual([1]);
    expect(applyFilters(viewsWith(false), drawing).map((view) => view.id)).toEqual([10]);
  });

  it('keeps a fork with only original tags out of the untagged filter and the unsorted queue', () => {
    const data = indexUserData({
      tags: [DRAWING],
      repoTags: [tagging(10, DRAWING.id)],
      forkStatus: [statusOf(1)],
    });
    const on = buildRepoViews([UPSTREAM, ownFork(1)], data, { forkTags: true });
    const off = buildRepoViews([UPSTREAM, ownFork(1)], data, { forkTags: false });
    const untagged = { ...DEFAULT_FILTERS, untagged: true };

    expect(applyFilters(on, untagged)).toEqual([]);
    expect(isUnsorted(viewOf(on, 1))).toBe(false);
    expect(applyFilters(off, untagged).map((view) => view.id)).toEqual([1]);
    expect(isUnsorted(viewOf(off, 1))).toBe(true);
  });

  it('gives no tags from an original the library no longer has, and counts the fork out', () => {
    const unstarred = { ...UPSTREAM, sources: { starred: false, owned: false }, starredAt: null };
    const gone = { ...UPSTREAM, status: 'gone' as const, goneAt: '2026-12-01T00:00:00.000Z' };
    for (const original of [unstarred, gone]) {
      const views = buildRepoViews([original, ownFork(1), OTHER], DATA, { forkTags: true });
      const fork = viewOf(views, 1);
      const without = buildRepoViews([original, OTHER], DATA, { forkTags: true });
      const drawing = (list: readonly RepoView[]) =>
        tagFacets(list).find((facet) => facet.tag.id === DRAWING.id)?.count ?? 0;

      expect(fork.inheritedTags).toEqual([]);
      expect(fork.originalId).toBeNull();
      expect(fork.shownTagIds).toEqual(['tag-react', 'tag-trials']);
      expect(viewOf(views, 10).ownForks).toEqual([]);
      expect(drawing(views)).toBe(drawing(without));
    }
  });

  it('takes an original the user saved in the extension, though not starred', () => {
    const unstarred = { ...UPSTREAM, sources: { starred: false, owned: false }, starredAt: null };
    const data = indexUserData({
      tags: [REACT, DRAWING],
      repoTags: [tagging(10, DRAWING.id)],
      savedRepos: [{ ...saved(10, UPSTREAM.fullName), fullName: UPSTREAM.fullName }],
      forkStatus: [statusOf(1)],
    });

    const fork = viewOf(buildRepoViews([unstarred, ownFork(1)], data, { forkTags: true }), 1);

    expect(fork.inheritedTags.map((each) => each.name)).toEqual(['Drawing']);
    expect(fork.originalId).toBe(10);
  });

  it('counts the original tags in the tag facets, once per repository', () => {
    const facets = tagFacets(viewsWith(true));

    expect(facets.map((facet) => [facet.tag.name, facet.count])).toEqual([
      ['Drawing', 2],
      ['React', 2],
      ['Trials', 2],
    ]);
    expect(tagFacets(viewsWith(false)).map((facet) => [facet.tag.name, facet.count])).toEqual([
      ['React', 2],
      ['Trials', 2],
      ['Drawing', 1],
    ]);
  });

  // One level only: a fork of an own fork gets that fork's own tags, not what it inherits.
  it('inherits one level only', () => {
    const middle = ownFork(2, { fullName: 'example-org/fork-1' });
    const top = sampleRepo({ id: 30, nodeId: 'R_30', fullName: 'upstream-org/fork-1' });
    const data = indexUserData({
      tags: [REACT, DRAWING],
      repoTags: [tagging(30, REACT.id), tagging(2, DRAWING.id)],
      forkStatus: [
        statusOf(1),
        statusOf(2, { parentFullName: 'upstream-org/fork-1', parentKey: 'upstream-org/fork-1' }),
      ],
    });

    const views = buildRepoViews([ownFork(1), middle, top], data, { forkTags: true });

    expect(viewOf(views, 2).inheritedTags.map((each) => each.name)).toEqual(['React']);
    expect(viewOf(views, 1).inheritedTags.map((each) => each.name)).toEqual(['Drawing']);
  });

  // F7: the bulk actions work on the fork's own tags: a bulk add of a tag it shows from the
  // original gives it its own, and a bulk remove finds no own tag to remove.
  it('keeps the bulk actions on the own tags of a fork', () => {
    const fork = viewOf(viewsWith(true), 1);
    const context = { tags: [REACT, DRAWING, TRIALS], folders: [], canWriteStars: false };

    const added = planBulk({ kind: 'addTag', tag: { id: DRAWING.id } }, [fork], context);
    const removed = planBulk({ kind: 'removeTag', tagId: DRAWING.id }, [fork], context);

    expect(added.success && added.data.changeCount).toBe(1);
    // Code review LOW-5: a fork that only shows the tag from its original says so apart.
    expect(removed.success && removed.data.steps[0]?.noOps).toEqual([
      { repoId: 1, reason: 'inherited-tag' },
    ]);
    const other = planBulk(
      { kind: 'removeTag', tagId: DRAWING.id },
      [viewOf(viewsWith(), 1)],
      context,
    );
    expect(other.success && other.data.steps[0]?.noOps).toEqual([
      { repoId: 1, reason: 'lacks-tag' },
    ]);
  });

  it.each([
    ['en', 1, '1 gets the tag from its original'],
    ['en', 3, '3 get the tag from their original'],
    ['he', 1, 'ריפו אחד מקבל את התג מהמקור שלו'],
    ['he', 2, 'שני ריפוזיטוריז מקבלים את התג מהמקור שלהם'],
    ['he', 5, '5 ריפוזיטוריז מקבלים את התג מהמקור שלהם'],
  ] as const)(
    'words the forks that get a removed tag from their original (%s, %d)',
    (locale, count, text) => {
      expect(createTranslator(locale)(NO_OP_KEYS['inherited-tag'], { count })).toBe(text);
    },
  );

  it('keeps toRepoView for one repository, with no original', () => {
    const view = toRepoView(ownFork(1), DATA);

    expect(view.originalId).toBeNull();
    expect(view.inheritedTags).toEqual([]);
    expect(view.ownForks).toEqual([]);
    expect(view.shownTagIds).toEqual(view.tagIds);
  });
});
