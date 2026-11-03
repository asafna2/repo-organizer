import type { RepoView } from './repo-view';

export const TRI_STATES = ['any', 'only', 'exclude'] as const;
export type TriState = (typeof TRI_STATES)[number];

export const SOURCE_FILTERS = ['starred', 'owned'] as const;
export type SourceFilter = (typeof SOURCE_FILTERS)[number];

export interface RepoFilters {
  readonly fork: TriState;
  readonly archived: TriState;
  readonly private: TriState;
  readonly gone: TriState;
  readonly languages: readonly string[];
  readonly sources: readonly SourceFilter[];
}

export const DEFAULT_FILTERS: RepoFilters = {
  fork: 'any',
  archived: 'any',
  private: 'any',
  gone: 'exclude',
  languages: [],
  sources: [],
};

export type RepoPredicate = (view: RepoView) => boolean;

export interface LanguageFacet {
  readonly language: string;
  readonly count: number;
}

export function createFilterPredicate(filters: RepoFilters): RepoPredicate {
  throw new Error(`not implemented: ${typeof filters}`);
}

export function matchesFilters(view: RepoView, filters: RepoFilters): boolean {
  throw new Error(`not implemented: ${typeof view} ${typeof filters}`);
}

export function applyFilters(
  views: readonly RepoView[],
  filters: RepoFilters,
): readonly RepoView[] {
  throw new Error(`not implemented: ${typeof views} ${typeof filters}`);
}

export function languageFacets(views: readonly RepoView[]): readonly LanguageFacet[] {
  throw new Error(`not implemented: ${typeof views}`);
}
