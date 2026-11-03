// The Phase 2 filters of FR-09: fork, archived, private, gone, language and source (starred or
// owned). Filters that need user data (untagged, overdue, folder, the saved source and owners)
// arrive with that data in later phases. Booleans are not indexed (A29), so every filter runs in
// memory on RepoView, as one predicate compiled per query.
import type { Tag } from '@/shared/db/types';
import type { RepoView } from './repo-view';

/** `only`: just the repositories that have the property; `exclude`: just those that lack it. */
export const TRI_STATES = ['any', 'only', 'exclude'] as const;
export type TriState = (typeof TRI_STATES)[number];

/** The GitHub lists a repository comes from. The saved source (FR-19) joins in Phase 3. */
export const SOURCE_FILTERS = ['starred', 'owned', 'saved'] as const;
export type SourceFilter = (typeof SOURCE_FILTERS)[number];

export const TAG_MODES = ['any', 'all'] as const;
export type TagMode = (typeof TAG_MODES)[number];

export interface TagFacet {
  readonly tag: Tag;
  readonly count: number;
}

export function tagFacets(views: readonly RepoView[]): readonly TagFacet[] {
  throw new Error(`not implemented: ${String(views.length)}`);
}

export interface RepoFilters {
  readonly fork: TriState;
  readonly archived: TriState;
  readonly private: TriState;
  /** `exclude` by default: a gone repository shows only in the gone filter (PRD 3.5). */
  readonly gone: TriState;
  /** Any of these languages, compared without case; empty means any language. */
  readonly languages: readonly string[];
  /** Any of these sources; empty means any source. */
  readonly sources: readonly SourceFilter[];
  readonly tags: readonly string[];
  readonly tagMode: TagMode;
  readonly untagged: boolean;
}

export const DEFAULT_FILTERS: RepoFilters = {
  fork: 'any',
  archived: 'any',
  private: 'any',
  gone: 'exclude',
  languages: [],
  sources: [],
  tags: [],
  tagMode: 'any',
  untagged: false,
};

export type RepoPredicate = (view: RepoView) => boolean;

export interface LanguageFacet {
  readonly language: string;
  readonly count: number;
}

function matchesTriState(value: boolean, state: TriState): boolean {
  return state === 'any' || (state === 'only') === value;
}

function languagePredicate(languages: readonly string[]): (language: string | null) => boolean {
  if (languages.length === 0) {
    return () => true;
  }
  const wanted: ReadonlySet<string> = new Set(languages.map((language) => language.toLowerCase()));
  return (language) => language !== null && wanted.has(language.toLowerCase());
}

/** Compiles the filters once, so a query over 10,000 views does no setup per view. */
export function createFilterPredicate(filters: RepoFilters): RepoPredicate {
  const languageMatches = languagePredicate(filters.languages);
  const { sources } = filters;
  return (view) =>
    matchesTriState(view.isFork, filters.fork) &&
    matchesTriState(view.isArchived, filters.archived) &&
    matchesTriState(view.isPrivate, filters.private) &&
    matchesTriState(view.status === 'gone', filters.gone) &&
    languageMatches(view.language) &&
    (sources.length === 0 || sources.some((source) => view.sources[source]));
}

/** Whether one view passes every filter. */
export function matchesFilters(view: RepoView, filters: RepoFilters): boolean {
  return createFilterPredicate(filters)(view);
}

/** The views that pass every filter, in their order. The input is never changed. */
export function applyFilters(
  views: readonly RepoView[],
  filters: RepoFilters,
): readonly RepoView[] {
  return views.filter(createFilterPredicate(filters));
}

/**
 * How many of the views use each language, most used first and then by name, for the language
 * filter. Repositories without a language are left out.
 */
export function languageFacets(views: readonly RepoView[]): readonly LanguageFacet[] {
  const languages = views.flatMap((view) => (view.language === null ? [] : [view.language]));
  const groups = Map.groupBy(languages, (language) => language);
  // Each language is one group, so two facets never have the same name.
  return [...groups]
    .map(([language, uses]) => ({ language, count: uses.length }))
    .toSorted((a, b) => b.count - a.count || (a.language < b.language ? -1 : 1));
}
