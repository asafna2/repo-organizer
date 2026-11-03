// The due filter of FR-09 (overdue) and the groups of PRD 3.6 (T5.07), on a view's fire time
// (`followUpAt`, from `nextFireAt`: a snooze moves the item). "Now" and the zone come from the
// caller (the system clock and the browser's zone by default); the group limits are computed once
// per query, so 10,000 views cost one number compare each (NFR-04).
import { dueGroup, dueWindow, type DueGroup, type DueWindow } from '@/features/follow-ups/due-calc';
import { systemClock } from '@/shared/time/clock';
import { systemTimeZone } from '@/shared/time/zoned-time';
import type { RepoView } from './repo-view';

/** `scheduled`: any open follow-up; a group: its follow-ups; `none`: no open follow-up. */
export const DUE_FILTERS = [
  'any',
  'scheduled',
  'overdue',
  'today',
  'week',
  'later',
  'none',
] as const;
export type DueFilter = (typeof DUE_FILTERS)[number];

/** "Now" and the zone for the due filter; the system clock and zone by default. */
export interface FilterContext {
  readonly now?: number;
  readonly timeZone?: string;
}

export type DueCounts = Readonly<Record<'scheduled' | DueGroup, number>>;

/** Whether a due filter reads the clock: only the time groups do (review L7). */
export function isTimedDueFilter(filter: DueFilter): boolean {
  return filter !== 'any' && filter !== 'scheduled' && filter !== 'none';
}

/** The group limits for the context's moment and zone. */
export function windowOf(context: FilterContext = {}): DueWindow {
  return dueWindow(context.now ?? systemClock.now(), context.timeZone ?? systemTimeZone());
}

export function duePredicate(
  filter: DueFilter,
  context: FilterContext,
): (view: RepoView) => boolean {
  switch (filter) {
    case 'any':
      return () => true;
    case 'scheduled':
      return (view) => view.followUpAt !== null;
    case 'none':
      return (view) => view.followUpAt === null;
    default: {
      const window = windowOf(context);
      return (view) => view.followUpAt !== null && dueGroup(view.followUpAt, window) === filter;
    }
  }
}

/** How many of the views have a follow-up, and how many are in each group (the sidebar). */
export function dueCounts(views: readonly RepoView[], context: FilterContext = {}): DueCounts {
  const window = windowOf(context);
  const groups = views.flatMap((view) =>
    view.followUpAt === null ? [] : [dueGroup(view.followUpAt, window)],
  );
  const byGroup = Map.groupBy(groups, (group) => group);
  const count = (group: DueGroup) => byGroup.get(group)?.length ?? 0;
  return {
    scheduled: groups.length,
    overdue: count('overdue'),
    today: count('today'),
    week: count('week'),
    later: count('later'),
  };
}
