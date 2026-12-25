// D64 (S01, S5): the repository the grid pins first at double width. Of the repositories shown,
// the one whose open follow-up fires soonest, when it fires before tomorrow in the page's zone:
// late, or due today. It is taken from the follow-up's time, never from a text.
import { dueWindow } from '@/features/follow-ups/due-calc';
import type { RepoView } from '@/features/search/repo-view';

export function dueLead(
  shown: readonly RepoView[],
  now: number,
  timeZone: string,
): RepoView | null {
  const { tomorrowStart } = dueWindow(now, timeZone);
  return shown.reduce<RepoView | null>((lead, view) => {
    const at = view.followUpAt;
    if (at === null || at >= tomorrowStart) {
      return lead;
    }
    return lead === null || at < (lead.followUpAt ?? Number.POSITIVE_INFINITY) ? view : lead;
  }, null);
}

/** The repositories shown, with the lead first and the others in their order. */
export function leadFirst(shown: readonly RepoView[], lead: RepoView | null): readonly RepoView[] {
  if (lead === null || shown[0]?.id === lead.id) {
    return shown;
  }
  return [lead, ...shown.filter((view) => view.id !== lead.id)];
}
