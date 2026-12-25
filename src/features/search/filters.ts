// The filters of FR-09: fork, archived, private, gone, language, source (starred, owned or, from
// Phase 3, saved in the extension), tags (any or all of the chosen tags, or untagged) and, from
// Phase 4, a folder with its subfolders (D43), the unsorted queue (FR-07) and an owner (FR-20);
// from Phase 5, the follow-up dates, overdue among them (due-filter.ts). Booleans are not indexed (A29), so every filter runs in
// memory on RepoView, as one predicate compiled per query. D63: the tag filters and the tag
// facets see the tags a repository shows, an own fork's original tags with its own
// (`shownTagIds`), so the count of a tag in the sidebar is what choosing it finds.
import { isUnsorted } from '@/features/folders/unsorted';
import type { Tag } from '@/shared/db/types';
import { duePredicate, type DueFilter, type FilterContext } from './due-filter';
import type { RepoView } from './repo-view';

/** `only`: just the repositories that have the property; `exclude`: just those that lack it. */
export const TRI_STATES = ['any', 'only', 'exclude'] as const;
export type TriState = (typeof TRI_STATES)[number];

/** Where a repository comes from: a GitHub list, or saved in the extension (FR-19). */
export const SOURCE_FILTERS = ['starred', 'owned', 'saved'] as const;
export type SourceFilter = (typeof SOURCE_FILTERS)[number];

/** `any`: at least one of the chosen tags; `all`: every one of them. */
export const TAG_MODES = ['any', 'all'] as const;
export type TagMode = (typeof TAG_MODES)[number];

export interface TagFacet {
  readonly tag: Tag;
  readonly count: number;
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
  /** Tag ids (they survive a rename); empty means no tag filter. */
  readonly tags: readonly string[];
  readonly tagMode: TagMode;
  /** Only repositories without any tag (the "untagged" filter of FR-09). */
  readonly untagged: boolean;
  /** Phase 4: a folder id; its subfolders' repositories count too (D43). Null: any folder. */
  readonly folder: string | null;
  /** Phase 4: only the "unsorted" queue, no tags and no folder at any level (FR-07). */
  readonly unsorted: boolean;
  /** Phase 4: one owner login, compared without case (FR-20). Null: any owner. */
  readonly owner: string | null;
  /** Phase 4: only repositories in no GitHub List at the last read import (T4.10). */
  readonly notInList: boolean;
  /** Phase 5: the follow-up dates (FR-08, FR-09 overdue); `any` keeps every repository. */
  readonly due: DueFilter;
  /** Round 3 (the user's item 17): only own forks that lack upstream commits (behind, diverged). */
  readonly forkBehind: boolean;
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
  folder: null,
  unsorted: false,
  owner: null,
  notInList: false,
  due: 'any',
  forkBehind: false,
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

function tagPredicate(filters: RepoFilters): RepoPredicate {
  const { tags, tagMode, untagged } = filters;
  const tagsMatch: RepoPredicate =
    tags.length === 0
      ? () => true
      : tagMode === 'all'
        ? (view) => tags.every((id) => view.shownTagIds.includes(id))
        : (view) => tags.some((id) => view.shownTagIds.includes(id));
  return untagged ? (view) => view.shownTagIds.length === 0 && tagsMatch(view) : tagsMatch;
}

/** Phase 4: the folder (with its subfolders), the unsorted queue and the owner. */
function organizationPredicate(filters: RepoFilters): RepoPredicate {
  const { folder, unsorted } = filters;
  const owner = filters.owner?.toLowerCase() ?? null;
  const { notInList } = filters;
  return (view) =>
    (folder === null || view.folderScopeIds.includes(folder)) &&
    (!unsorted || isUnsorted(view)) &&
    (owner === null || view.ownerLogin.toLowerCase() === owner) &&
    (!notInList || view.listIds.length === 0);
}

/** Round 3 (the user's item 17): an own fork that lacks commits of its upstream. */
function isForkBehind(view: RepoView): boolean {
  const state = view.forkStatus?.state ?? null;
  return state === 'behind' || state === 'diverged';
}

/** Compiles the filters once, so a query over 10,000 views does no setup per view. */
export function createFilterPredicate(
  filters: RepoFilters,
  context: FilterContext = {},
): RepoPredicate {
  const dueMatches = duePredicate(filters.due, context);
  const languageMatches = languagePredicate(filters.languages);
  const tagsMatch = tagPredicate(filters);
  const organized = organizationPredicate(filters);
  const { sources } = filters;
  return (view) =>
    matchesTriState(view.isFork, filters.fork) &&
    matchesTriState(view.isArchived, filters.archived) &&
    matchesTriState(view.isPrivate, filters.private) &&
    matchesTriState(view.status === 'gone', filters.gone) &&
    languageMatches(view.language) &&
    (sources.length === 0 || sources.some((source) => view.sources[source])) &&
    tagsMatch(view) &&
    organized(view) &&
    dueMatches(view) &&
    (!filters.forkBehind || isForkBehind(view));
}

/** Whether one view passes every filter. */
export function matchesFilters(
  view: RepoView,
  filters: RepoFilters,
  context: FilterContext = {},
): boolean {
  return createFilterPredicate(filters, context)(view);
}

/** The views that pass every filter, in their order. The input is never changed. */
export function applyFilters(
  views: readonly RepoView[],
  filters: RepoFilters,
  context: FilterContext = {},
): readonly RepoView[] {
  return views.filter(createFilterPredicate(filters, context));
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

/**
 * How many of the views each folder holds, its subfolders included (D43): a repository in two
 * subfolders of one folder counts once for it. Folders that hold none of the views are absent.
 */
export function folderCounts(views: readonly RepoView[]): ReadonlyMap<string, number> {
  const groups = Map.groupBy(
    views.flatMap((view) => view.folderScopeIds),
    (id) => id,
  );
  return new Map([...groups].map(([id, uses]) => [id, uses.length]));
}

/**
 * How many of the views show each tag (D63: an own fork's original tags count with its own; a
 * view never holds one tag twice), most used first and then by normalized name (then id), for
 * the tag filter. Tags on none of the views are left out.
 */
export function tagFacets(views: readonly RepoView[]): readonly TagFacet[] {
  const groups = Map.groupBy(
    views.flatMap((view) => [...view.tags, ...view.inheritedTags]),
    (tag) => tag.id,
  );
  return [...groups.values()]
    .flatMap((uses) => (uses[0] === undefined ? [] : [{ tag: uses[0], count: uses.length }]))
    .toSorted(
      (a, b) =>
        b.count - a.count ||
        (a.tag.normalized < b.tag.normalized ? -1 : a.tag.normalized > b.tag.normalized ? 1 : 0) ||
        (a.tag.id < b.tag.id ? -1 : 1),
    );
}
