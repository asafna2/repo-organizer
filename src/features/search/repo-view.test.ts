import { describe, expect, it } from 'vitest';
import { sampleRepo } from '../../../tests/fixtures/repos';
import type { Repo } from '@/shared/db/types';
import { buildRepoViews, toRepoView } from './repo-view';

function deepFreeze<T>(value: T): T {
  if (typeof value === 'object' && value !== null) {
    Object.values(value).forEach((child: unknown) => deepFreeze(child));
    Object.freeze(value);
  }
  return value;
}

const QAMATS = String.fromCodePoint(0x05b8);
const SHIN_DOT = String.fromCodePoint(0x05c1);
const HOLAM = String.fromCodePoint(0x05b9);

describe('toRepoView', () => {
  it('keeps every repository field and adds the name and its sort key', () => {
    const repo = sampleRepo({ fullName: 'Example-Org/Toolkit-JS', ownerLogin: 'Example-Org' });

    const view = toRepoView(repo);

    expect(view).toMatchObject(repo);
    expect(view.name).toBe('Toolkit-JS');
    expect(view.nameKey).toBe('toolkit-js');
  });

  it('searches the full name, the description and the topics, one field per line', () => {
    const view = toRepoView(
      sampleRepo({
        fullName: 'example-org/toolkit',
        description: 'Command line Tools',
        topics: ['cli', 'Developer-Tools'],
      }),
    );

    expect(view.searchText).toBe('example-org/toolkit\ncommand line tools\ncli\ndeveloper-tools');
  });

  it('leaves the language out of the search text', () => {
    const view = toRepoView(sampleRepo({ language: 'Haskell', description: null, topics: [] }));

    expect(view.searchText).not.toContain('haskell');
    expect(view.searchText).toBe('example-user/example-repo\n');
  });

  it('normalizes Hebrew text: niqqud dropped and final letters folded', () => {
    const view = toRepoView(
      sampleRepo({ description: `ש${QAMATS}${SHIN_DOT}לו${HOLAM}ם עולם`, topics: ['עברית'] }),
    );

    expect(view.searchText).toBe('example-user/example-repo\nשלומ עולמ\nעברית');
  });

  it('uses the whole full name as the name when it has no owner part', () => {
    expect(toRepoView(sampleRepo({ fullName: 'no-owner' })).name).toBe('no-owner');
  });
});

describe('buildRepoViews', () => {
  it('builds one view per repository, in order, without changing frozen input', () => {
    const repos: readonly Repo[] = deepFreeze([
      sampleRepo({ id: 3, fullName: 'example-org/gamma' }),
      sampleRepo({ id: 1, fullName: 'example-org/alpha' }),
      sampleRepo({ id: 2, fullName: 'example-user/beta' }),
    ]);
    const before = structuredClone(repos);

    const views = buildRepoViews(repos);

    expect(views.map((view) => [view.id, view.name])).toEqual([
      [3, 'gamma'],
      [1, 'alpha'],
      [2, 'beta'],
    ]);
    expect(repos).toEqual(before);
    expect(views[0]).not.toBe(repos[0]);
  });

  it('builds nothing from nothing', () => {
    expect(buildRepoViews([])).toEqual([]);
  });
});
