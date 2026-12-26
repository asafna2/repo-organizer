// D64 (N10): the numbers of the new look's head, from stored records only. The total of the view
// with how many joined it in each of the last 12 weeks and in the last 7 days; how many have tags
// (own, or an own fork's original's, D63) and their share; how many wait in the unsorted queue
// (FR-07) and how many of those joined in the last 7 days. A repository joined the library when it
// was starred or saved in the extension, or made, for an own repository; with no stored date for
// any repository the weekly numbers are left out (null) rather than made up. When the tags were
// given is not stored, so the tagged number has no weekly change. Review V: what the clock does
// not move is read once per view (libraryBase); each 30-second step of the page's clock only
// counts the weeks again (statsAt), since reading 10,000 dates at each step took over 100 ms.
import { isUnsorted } from '@/features/folders/unsorted';
import type { RepoView } from '@/features/search/repo-view';

export const WEEK_MS = 7 * 24 * 60 * 60 * 1000;
export const WEEKS_SHOWN = 12;

export interface LibraryStats {
  readonly total: number;
  /** How many joined in each of the last 12 weeks, the oldest first; null when no date tells. */
  readonly weeks: readonly number[] | null;
  /** How many joined in the last 7 days (the last of `weeks`); null when no date tells. */
  readonly totalWeek: number | null;
  readonly tagged: number;
  /** The tagged share of the total, rounded to a whole percent; 0 for an empty view. */
  readonly taggedPercent: number;
  /** Null while the user data is not read: before it, every repository looks unsorted. */
  readonly unsorted: number | null;
  readonly unsortedWeek: number | null;
}

/** When the repository joined the library, in milliseconds; null when no stored date says. */
export function joinedAt(view: RepoView): number | null {
  const dates = [view.starredAt, view.savedAt, view.sources.owned ? view.createdAt : null];
  const times = dates.flatMap((date) => {
    const time = date === null ? Number.NaN : Date.parse(date);
    return Number.isFinite(time) ? [time] : [];
  });
  return times.length === 0 ? null : Math.min(...times);
}

/** The week a time falls in, counted back from `now`: 0 for the last 7 days; null if in the future. */
function weeksAgo(time: number, now: number): number | null {
  const age = now - time;
  return age < 0 ? null : Math.floor(age / WEEK_MS);
}

/** How many of `times` fall `back` weeks before `now`. */
function countAt(times: readonly number[], now: number, back: number): number {
  return times.reduce((count, time) => (weeksAgo(time, now) === back ? count + 1 : count), 0);
}

/** What the head counts of a view that the clock does not move, read once per view. */
export interface LibraryBase {
  readonly total: number;
  /** The known times the repositories joined; `dated` is false when none is known. */
  readonly joined: readonly number[];
  readonly dated: boolean;
  readonly tagged: number;
  readonly unsorted: number;
  /** The known times the unsorted repositories joined. */
  readonly unsortedJoined: readonly number[];
}

const isTime = (time: number | null): time is number => time !== null;

export function libraryBase(views: readonly RepoView[]): LibraryBase {
  const joined = views.map(joinedAt);
  const unsorted = views.flatMap((view, index) =>
    isUnsorted(view) ? [joined[index] ?? null] : [],
  );
  const known = joined.filter(isTime);
  return {
    total: views.length,
    joined: known,
    dated: known.length > 0,
    tagged: views.filter((view) => view.shownTagIds.length > 0).length,
    unsorted: unsorted.length,
    unsortedJoined: unsorted.filter(isTime),
  };
}

/** The head's numbers of a view at `now`: the weeks counted again, no date read. */
export function statsAt(base: LibraryBase, now: number, userDataKnown: boolean): LibraryStats {
  const weeks = base.dated
    ? Object.freeze(
        Array.from({ length: WEEKS_SHOWN }, (_, index) =>
          countAt(base.joined, now, WEEKS_SHOWN - 1 - index),
        ),
      )
    : null;
  const { total, tagged } = base;
  return {
    total,
    weeks,
    totalWeek: weeks === null ? null : (weeks.at(-1) ?? 0),
    tagged,
    taggedPercent: total === 0 ? 0 : Math.round((tagged / total) * 100),
    unsorted: userDataKnown ? base.unsorted : null,
    unsortedWeek: userDataKnown && weeks !== null ? countAt(base.unsortedJoined, now, 0) : null,
  };
}

export function libraryStats(
  views: readonly RepoView[],
  now: number,
  userDataKnown: boolean,
): LibraryStats {
  return statsAt(libraryBase(views), now, userDataKnown);
}
