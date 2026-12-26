// D64: the views the new look's counts cover, and how they write a count. A repository removed
// from GitHub counts nowhere, as in today's sidebar; the figures are Latin digits in both
// languages. The sidebar's groups and the tags' shelf share them (round 26).
import { useMemo } from 'react';
import type { RepoView } from '@/features/search/repo-view';

/** A count's figures: Latin digits, grouped, in Hebrew too. */
export const COUNT = new Intl.NumberFormat('en');

/** The views still on GitHub, for the counts. */
export function useActiveViews(views: readonly RepoView[] | null): readonly RepoView[] {
  return useMemo(() => (views ?? []).filter((view) => view.status !== 'gone'), [views]);
}
