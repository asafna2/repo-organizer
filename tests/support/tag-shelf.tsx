// The tags' shelf (TagShelf.tsx) on the library's own route (the URL hash), for its tests: views
// whose tags have the counts asked for, a harness that draws the shelf in a folder's column or in
// the library's as the route says, so a press in a folder draws it anew as NewLibraryScreen.tsx
// does, and the queries of its parts.
import { screen, within } from '@testing-library/react';
import type { ReactElement } from 'react';
import { vi } from 'vitest';
import { sampleRepo } from '../fixtures/repos';
import { tag, tagging } from './sync-data';
import { renderIn } from './ui';
import { useLibraryRoute } from '@/features/dashboard-ui/use-library-route';
import { TagShelf, type ShelfFocus } from '@/features/new-look/library/TagShelf';
import { buildRepoViews, indexUserData, type RepoView } from '@/features/search/repo-view';
import { he } from '@/shared/i18n/he';

export type Entry = readonly [name: string, count: number];

/** The library's views: tag `t<i>` named by entry i, on the first `count` repositories. */
export function viewsOf(entries: readonly Entry[], gone: readonly number[] = []) {
  const size = Math.max(...entries.map(([, count]) => count));
  const repos = Array.from({ length: size }, (_, index) =>
    sampleRepo({
      id: index + 1,
      fullName: `octo/repo-${String(index + 1)}`,
      status: gone.includes(index + 1) ? 'gone' : 'active',
    }),
  );
  const tags = entries.map(([name], index) => tag(`t${String(index)}`, name));
  const repoTags = entries.flatMap(([, count], index) =>
    Array.from({ length: count }, (_, repo) => tagging(repo + 1, `t${String(index)}`)),
  );
  return buildRepoViews(repos, indexUserData({ tags, repoTags }));
}

/** `size` tags, each used once less than the one before it; three of them hold "re". */
export function many(size: number): readonly Entry[] {
  const named = ['React', 'go', 'maps', 'Redis', 'tiles', 'web', 'cli', 'Three.js'];
  return Array.from({ length: size }, (_, index) => [
    named[index] ?? `x${String(index)}`,
    size - index,
  ]);
}

interface HarnessProps {
  readonly views: readonly RepoView[] | null;
  readonly compact: boolean;
  readonly onManage: () => void;
  readonly focusRef: { current: ShelfFocus | null };
}

/** The shelf in a folder's column or in the library's: a press from a folder swaps them. */
function Harness(props: HarnessProps): ReactElement {
  const route = useLibraryRoute();
  const shelf = <TagShelf route={route} {...props} />;
  return route.page.kind === 'folder' ? <div>{shelf}</div> : <section>{shelf}</section>;
}

export function showShelf(
  views: readonly RepoView[] | null,
  hash = '#/',
  options: Partial<Omit<HarnessProps, 'views'>> = {},
) {
  window.history.replaceState(null, '', hash);
  const onManage = options.onManage ?? vi.fn();
  const focusRef = options.focusRef ?? { current: null };
  const compact = options.compact ?? false;
  const result = renderIn('he', <Harness {...{ views, onManage, focusRef, compact }} />);
  return { ...result, onManage, focusRef };
}

export const shelfRegion = (): HTMLElement =>
  screen.getByRole('region', { name: he['tags.sidebar.title'] });
export const tagBar = (): HTMLElement =>
  within(shelfRegion()).getByRole('toolbar', { name: he['look.shelf.group'] });
export const tagNames = (): readonly string[] =>
  within(tagBar())
    .getAllByRole('button')
    .map((button) => button.querySelector('bdi')?.textContent ?? '');
export const chipNamed = (name: string): HTMLElement =>
  within(tagBar()).getByRole('button', { name: new RegExp(`^${name}\\s`, 'u') });
export const findField = (): HTMLElement =>
  within(shelfRegion()).getByRole('searchbox', { name: he['look.shelf.find'] });
