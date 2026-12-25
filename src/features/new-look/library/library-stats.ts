// D64 (N10): the numbers of the new look's head, from stored records only. The total of the view
// with how many joined it in each of the last 12 weeks and in the last 7 days; how many have tags
// (own, or an own fork's original's, D63) and their share; how many wait in the unsorted queue
// (FR-07) and how many of those joined in the last 7 days. A repository joined the library when it
// was starred or saved in the extension, or made, for an own repository; with no stored date for
// any repository the weekly numbers are left out (null) rather than made up. When the tags were
// given is not stored, so the tagged number has no weekly change.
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

function weekCounts(joined: readonly (number | null)[], now: number): readonly number[] | null {
  if (joined.every((time) => time === null)) {
    return null;
  }
  const counts = Array.from({ length: WEEKS_SHOWN }, (_, index) => {
    const back = WEEKS_SHOWN - 1 - index;
    return joined.filter((time) => time !== null && weeksAgo(time, now) === back).length;
  });
  return Object.freeze(counts);
}

export function libraryStats(
  views: readonly RepoView[],
  now: number,
  userDataKnown: boolean,
): LibraryStats {
  const joined = views.map(joinedAt);
  const weeks = weekCounts(joined, now);
  const tagged = views.filter((view) => view.shownTagIds.length > 0).length;
  const unsorted = views.filter(isUnsorted);
  const thisWeek = (time: number | null) => time !== null && weeksAgo(time, now) === 0;
  return {
    total: views.length,
    weeks,
    totalWeek: weeks === null ? null : (weeks.at(-1) ?? 0),
    tagged,
    taggedPercent: views.length === 0 ? 0 : Math.round((tagged / views.length) * 100),
    unsorted: userDataKnown ? unsorted.length : null,
    unsortedWeek:
      userDataKnown && weeks !== null
        ? unsorted.filter((view) => thisWeek(joinedAt(view))).length
        : null,
  };
}
