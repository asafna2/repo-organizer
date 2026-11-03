// The due filter of FR-09 and PRD 3.6 (T5.07).
import type { DueGroup } from '@/features/follow-ups/due-calc';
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

function notImplemented(): never {
  throw new Error('not implemented');
}

export const duePredicate: (
  filter: DueFilter,
  context: FilterContext,
) => (view: RepoView) => boolean = (filter) => (filter === 'any' ? () => true : notImplemented());

export const dueCounts: (views: readonly RepoView[], context?: FilterContext) => DueCounts =
  notImplemented;
