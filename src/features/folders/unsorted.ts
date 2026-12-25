// The "unsorted" queue (FR-07, T4.05): every active repository, from any of the three sources
// (starred, owned or saved in the extension, FR-19), that has no tag and is in no folder at any
// level. A gone repository is not in it, and neither is an active row that no source holds any
// more (for example one unsaved before a sync caught up): the queue is what the user still has
// to sort. Pure functions over RepoView, for the triage queue (T4.08) and its counter. D63: an own
// fork that shows its original's tags is sorted by them (`shownTagIds`).
import type { RepoView } from '@/features/search/repo-view';

/** Whether the repository waits in the unsorted queue. */
export function isUnsorted(view: RepoView): boolean {
  const { starred, owned, saved } = view.sources;
  return (
    view.status === 'active' &&
    (starred || owned || saved) &&
    view.shownTagIds.length === 0 &&
    view.folderIds.length === 0
  );
}

/** The views of the unsorted queue, in their order. */
export function unsortedRepos(views: readonly RepoView[]): readonly RepoView[] {
  return views.filter(isUnsorted);
}

/** How many of the views are unsorted. */
export function countUnsorted(views: readonly RepoView[]): number {
  return views.reduce((count, view) => (isUnsorted(view) ? count + 1 : count), 0);
}
