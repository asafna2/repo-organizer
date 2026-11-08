// Text search of FR-09 and D27: in memory, with the query's tokens joined by AND; a view matches
// when every token is a substring of its normalized `searchText`. Normalization lets Hebrew and
// Latin text match the way people type it: case, accents, niqqud and cantillation, final letters,
// geresh and gershayim, bidi marks and full-width forms make no difference. `queryRepos` runs the
// filters, the search and the sort in one pass.
import type { FilterContext } from './due-filter';
import { createFilterPredicate } from './filters';
import type { RepoQuery } from './query-state';
import type { RepoView } from './repo-view';
import { sortRepos } from './sort';

/** Tokens past this many are ignored: a longer query only narrows an already short list. */
export const MAX_QUERY_TOKENS = 16;

const COMBINING_MARKS = /\p{M}/gu;
// Invisible format characters: bidi marks (often pasted with Hebrew text), zero-width joiners.
const FORMAT_CHARACTERS = /\p{Cf}/gu;
const HEBREW_FINAL_LETTERS = /[ךםןףץ]/gu;
const MAQAF = /\u05BE/gu;
const GERESH = /\u05F3/gu;
const GERSHAYIM = /\u05F4/gu;
const WHITESPACE = /\s+/u;

// Each Hebrew final letter comes right before its regular form in Unicode: final kaf U+05DA,
// kaf U+05DB, and likewise for mem, nun, pe and tsadi.
function regularForm(finalLetter: string): string {
  return String.fromCharCode(finalLetter.charCodeAt(0) + 1);
}

/**
 * Folds text for matching: compatibility forms (full-width letters, ligatures) are decomposed,
 * combining marks (accents, niqqud, cantillation) and format characters are dropped, letters are
 * lower-cased, Hebrew final letters become their regular form (so "עץ" finds "עצים"), the maqaf
 * becomes a hyphen and geresh and gershayim become an apostrophe and a double quote.
 */
export function normalizeSearchText(text: string): string {
  return text
    .normalize('NFKD')
    .replace(COMBINING_MARKS, '')
    .replace(FORMAT_CHARACTERS, '')
    .toLowerCase()
    .replace(HEBREW_FINAL_LETTERS, regularForm)
    .replace(MAQAF, '-')
    .replace(GERESH, "'")
    .replace(GERSHAYIM, '"');
}

/** The normalized tokens of a query: split on whitespace, each once, at most MAX_QUERY_TOKENS. */
export function tokenize(query: string): readonly string[] {
  const tokens = normalizeSearchText(query)
    .split(WHITESPACE)
    .filter((token) => token !== '');
  return [...new Set(tokens)].slice(0, MAX_QUERY_TOKENS);
}

/** Whether every token occurs in the view's text. No tokens match every view. */
export function matchesText(
  view: Pick<RepoView, 'searchText'>,
  tokens: readonly string[],
): boolean {
  return tokens.every((token) => view.searchText.includes(token));
}

/** The views whose text matches the query, in their order, as a new array. */
export function searchRepos(views: readonly RepoView[], text: string): readonly RepoView[] {
  const tokens = tokenize(text);
  return views.filter((view) => matchesText(view, tokens));
}

/** Filters, then text search, then sort: the dashboard's list for a query, as a new array. */
export function queryRepos(
  views: readonly RepoView[],
  query: RepoQuery,
  context: FilterContext = {},
): readonly RepoView[] {
  const passesFilters = createFilterPredicate(query.filters, context);
  const tokens = tokenize(query.text);
  const matched = views.filter((view) => passesFilters(view) && matchesText(view, tokens));
  return sortRepos(matched, query.sort);
}
