// Perf (E2E grid scroll, 2026-12-25): a view with no tags, inherited tags, own forks, folders or
// GitHub Lists holds one shared, frozen empty list instead of a new one, so a rebuild of 10,000
// views allocates no empty lists and a view keeps the same empty lists from build to build.
import { describe, expect, it } from 'vitest';
import { sampleRepo } from '../../../tests/fixtures/repos';
import { tag, tagging } from '../../../tests/support/sync-data';
import { buildRepoViews, indexUserData, toRepoView, type RepoView } from './repo-view';

const PLAIN = sampleRepo({ id: 1, nodeId: 'R_1', fullName: 'example-org/plain' });
const OTHER = sampleRepo({ id: 2, nodeId: 'R_2', fullName: 'example-org/other' });
const TAGGED = sampleRepo({ id: 3, nodeId: 'R_3', fullName: 'example-org/tagged' });

const REACT = tag('tag-react', 'React');
const DATA = indexUserData({ tags: [REACT], repoTags: [tagging(3, REACT.id)] });

const EMPTY_LISTS = [
  'tags',
  'tagIds',
  'inheritedTags',
  'shownTagIds',
  'ownForks',
  'folderIds',
  'folderScopeIds',
  'listIds',
] as const;

function listsOf(view: RepoView): readonly unknown[] {
  return EMPTY_LISTS.map((key) => view[key]);
}

describe('the empty lists of a view', () => {
  it('are one shared list between views', () => {
    const [plain, other] = buildRepoViews([PLAIN, OTHER], DATA, { forkTags: true });
    if (plain === undefined || other === undefined) {
      throw new Error('two views expected');
    }
    EMPTY_LISTS.forEach((key) => {
      expect(plain[key], key).toHaveLength(0);
      expect(plain[key], key).toBe(other[key]);
    });
  });

  it('stay the same from one build to the next', () => {
    const [first] = buildRepoViews([PLAIN], DATA);
    const [second] = buildRepoViews([PLAIN], DATA);
    if (first === undefined || second === undefined) {
      throw new Error('a view expected');
    }
    expect(listsOf(second)).toEqual(listsOf(first));
    listsOf(second).forEach((list, index) => {
      expect(list, EMPTY_LISTS[index]).toBe(listsOf(first)[index]);
    });
  });

  it('are frozen, so no caller can change the shared list', () => {
    const view = toRepoView(PLAIN);
    listsOf(view).forEach((list, index) => {
      expect(Object.isFrozen(list), EMPTY_LISTS[index]).toBe(true);
    });
  });

  it('leave a view with tags its own lists', () => {
    const [plain, tagged] = buildRepoViews([PLAIN, TAGGED], DATA);
    expect(tagged?.tagIds).toEqual([REACT.id]);
    expect(tagged?.shownTagIds).toEqual([REACT.id]);
    expect(tagged?.tagIds).not.toBe(plain?.tagIds);
  });
});
